// SPDX-License-Identifier: GPL-3.0-or-later
// The Export dialog, drawn as board desktop-09 with the differences in
// docs/design/import-export.md section 3: where it will play, the files in
// their three groups (those not built yet left out until v2), WAV's bits and loop under its tile, the ready check, the file
// name and the Export button. The workings are in export-model.js.
//
// Loaded on first use, with the writers.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // options: {
  //   song:     the song as it is now
  //   view:     'pro' or 'simple', for the wording
  //   untitled: what to call a song with no title
  //   choice:   the choice to start from (the last one, or the default)
  //   remember: function (choice), told of every change
  //   wavLoop:  function ({ times, fade, ... }), told when the WAV's times through the loop or fade change
  //   go:       function (song, choice) -> promise, run by Export; the
  //             dialog closes first
  //   hear:     function (song), optional: plays a song from the top (the
  //             ready check's "Hear the PT3 version"; without it the line
  //             is words only)
  // }
  // WAV's loop choices (EXP-014): the times through the loop, a number
  // from 1 up, and the Fade out at the end tick box. Used by the Export
  // dialog and Pro's Export stage and by Simple view's Share stage.
  // wav: { times, fade } to start from; change: function ({ times } or
  // { fade }), told of each change. lengthOf (optional): function (wav) ->
  // the WAV's length in seconds, shown beside the field (import-export.md
  // 11 point 3). -> { element, set(wav) }
  var fieldCount = 0;
  function wavLoopFields(doc, wav, change, lengthOf) {
    var h = ui.h, t = ui.t;
    fieldCount += 1;
    var timesId = 'export-wav-times-' + fieldCount, fadeId = 'export-wav-fade-' + fieldCount;
    var most = ui.exportModel.TIMES_MAX;
    var lengthOut = h(doc, 'output', { class: 'export-wav-length', for: timesId, 'data-help': 'export.wav.length', hidden: !lengthOf });
    function showLength(w) {
      if (!lengthOf) return;
      var seconds;
      try { seconds = lengthOf(ui.exportModel.cleanWav(w)); } catch { seconds = null; }
      lengthOut.textContent = typeof seconds === 'number' && ui.songLength ? t('export.wav.length', { length: ui.songLength(seconds) }) : '';
    }
    var times = h(doc, 'input', { type: 'number', class: 'export-wav-times value-field', id: timesId, min: '1', max: String(most), step: '1', inputmode: 'numeric',
      on: { change: function () { change({ times: times.value }); showLength({ times: times.value, fade: fade.checked }); } } });
    var fade = h(doc, 'input', { type: 'checkbox', class: 'export-wav-fade', id: fadeId,
      on: { change: function () { change({ fade: fade.checked }); } } });
    function set(w) {
      var c = ui.exportModel.cleanWav(w);
      times.value = String(c.times);
      fade.checked = c.fade;
      showLength(c);
    }
    set(wav);
    var element = h(doc, 'div', { class: 'export-wav-loop' }, [
      h(doc, 'label', { class: 'export-option', 'data-help': 'export.wav.times', for: timesId }, [
        h(doc, 'span', { class: 'export-option-label', text: t('export.wav.times') }), times
      ]),
      lengthOut,
      h(doc, 'label', { class: 'export-option', 'data-help': 'export.wav.fade', for: fadeId }, [
        fade, h(doc, 'span', { class: 'export-option-label', text: t('export.wav.fade') })
      ])
    ]);
    return { element: element, set: set };
  }

  function showExport(root, options) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t;
    var model = ui.exportModel;
    var view = options.view;
    var song = options.song;
    // A type ticked that cannot hold this song (PT3 for a song it cannot
    // play exactly) stays ticked: the dialog says why, offers the project
    // file or the nearest type, and Save is off until one is taken or the
    // type is unticked (import-export.md 12.2 point 4, board SaveCannot).
    var fit = function (c) { return c; };
    var choice = fit(model.cleanChoice(options.choice));
    var name = null;   // the file name typed, or null for the song's own

    var ready, goButton, loopFields, wavDetails, stemDetails, asmDetails, tapDetails, nameField, cannotBox;
    // A file's line and hover help: Stems' wording is still to come.
    var fmtId = function (id) { return id === 'stems' ? 'export.fmt.stems' : id === 'project' ? 'save.tile.project' : 'export.fmt.' + id; };
    var asmFields = {};
    var tapFields = {};
    var targetButtons = {}, fileBoxes = {};
    var titles = {};
    model.sections().forEach(function (x) { titles[x.id] = x.title; });

    function baseName() {
      var typed = name === null ? '' : name;
      var named = typed.trim() ? { title: typed } : song;
      var full = model.fileName(named, 'pt3', options.untitled);
      return full.slice(0, -4);
    }
    // The song as the files will name it.
    function songNamed() {
      if (name === null || !name.trim()) return song;
      var copy = JSON.parse(JSON.stringify(song));
      copy.title = name.trim();
      return copy;
    }

    // The PT3 fit is out of the drawing (D0k, 9 December 2026): the dialog
    // is drawn without it, the fit then runs in slices (model.pt3Prepare)
    // and the dialog is drawn again when it is kept; while it runs past
    // model.PT3_WORKING_MS the ready check says so. The fit is also the
    // offer (EXP-012, 17 December 2026: PT3 is offered where the fit plays
    // every frame), so it says PT3 is being checked (pt3.export.checking).
    var workingSince = 0;
    var workingTimer = null;
    function update() {
      var seen = {};
      model.whileDrawing(function () { draw(seen); });
      track(seen, false);
    }
    // What is still to be made for the PT3 tile and for the ready check:
    // runs it in slices and draws again when it is kept. settled: the ready
    // lines are drawn (its paced run is done), so the working line may follow them.
    function track(seen, settled) {
      // The tile asks about the song, the ready check about it with its name.
      var named = songNamed();
      var waiting = [];
      if (fileBoxes.pt3 && model.pt3Pending(song, choice.target)) waiting.push(song);
      if (seen.pt3Working && named !== song && model.pt3Pending(named, choice.target)) waiting.push(named);
      if (!waiting.length) {
        workingSince = 0;
        return;
      }
      if (!workingSince) workingSince = Date.now();
      waiting.forEach(function (s) {
        model.pt3Prepare(s, choice.target).then(function () { if (ready.isConnected) update(); });
      });
      if (!workingTimer) {
        workingTimer = window.setTimeout(function () { workingTimer = null; if (ready.isConnected) update(); },
          Math.max(0, model.PT3_WORKING_MS - (Date.now() - workingSince)));
      }
      if (settled && Date.now() - workingSince >= model.PT3_WORKING_MS) {
        ready.appendChild(h(doc, 'li', { class: 'ready-line ready-working', 'data-help': 'export.ready', 'aria-live': 'polite' }, [
          h(doc, 'span', { text: t('pt3.export.checking', null, view) })
        ]));
      }
    }

    function draw(seen) {
      for (var id in targetButtons) targetButtons[id].setAttribute('aria-checked', String(choice.target === id));
      model.FILES.forEach(function (f) {
        var box = fileBoxes[f.id];
        if (!box) return;
        var off = model.offFor(f.id, song, choice.target);
        box.input.disabled = !model.usable(f.id, choice.target) || (!!off && choice.files.indexOf(f.id) === -1);
        box.tile.classList.toggle('off', !!off);
        box.tile.setAttribute('data-help', off || fmtId(f.id));
        drawSub(box.sub, f, off);
        box.input.checked = choice.files.indexOf(f.id) !== -1;
        box.tile.classList.toggle('on', box.input.checked);
      });
      // The bits and the loop are the stems' too.
      wavDetails.hidden = choice.files.indexOf('wav') === -1 && choice.files.indexOf('stems') === -1;
      // Stems per part or per chip channel: Pro view only (Simple view makes them per part).
      stemDetails.hidden = choice.files.indexOf('stems') === -1 || view === 'simple';
      stemDetails.querySelectorAll('[data-stems]').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-stems') === (choice.stems || 'part'))); });
      wavDetails.querySelectorAll('[data-bits]').forEach(function (b) { b.setAttribute('aria-checked', String(Number(b.getAttribute('data-bits')) === choice.wav.bits)); });
      loopFields.set(choice.wav);
      // Pro view only: Simple view makes the .asm with the defaults (game-export.md 9).
      asmDetails.hidden = choice.files.indexOf('asm') === -1 || view === 'simple';
      // The .tap's Address and Song address, Pro view only (game-export.md 2),
      // shown for the .tzx too: the same tape (import-export.md 13).
      tapDetails.hidden = !['tap', 'tzx'].some(function (id) { return choice.files.indexOf(id) !== -1; }) || view === 'simple';
      asmFields.binary.checked = choice.asm.binary;
      asmFields.romSafe.checked = choice.asm.romSafe;
      asmFields.steady.checked = choice.asm.steady;
      asmDetails.querySelectorAll('[data-what]').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-what') === choice.asm.what)); });
      asmDetails.querySelectorAll('[data-player-for]').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-player-for') === choice.asm.playerFor)); });
      // Memory bank (help text AO): the part in main memory only with a bank.
      asmDetails.querySelectorAll('[data-bank]').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-bank') === choice.asm.bank)); });
      asmFields.stubRow.style.display = choice.asm.bank === 'none' ? 'none' : '';
      // A field the model changed (the Address following the bank) shows it.
      ['address', 'stubAddress'].forEach(function (k) { if (asmFields[k].value !== choice.asm[k] && doc.activeElement !== asmFields[k]) asmFields[k].value = choice.asm[k]; });
      // "Player built for" is a choice of "Player only" (game-export.md section 2).
      if (asmFields.playerFor) asmFields.playerFor.style.display = choice.asm.what === 'player' ? '' : 'none';
      var named = songNamed();
      var n = model.fileCount(model.forSong(model.forView(choice, view), named), named);
      var blocked = false;
      goButton.querySelector('.label').textContent = n === 1 ? t('save.button.one') : t('save.button.many', { n: n });
      // A ticked type that cannot hold the song: why, and the two offers.
      var cannot = model.cannotHold(choice, song, view);
      ui.clear(cannotBox);
      cannotBox.hidden = !cannot.length;
      cannot.forEach(function (x) {
        cannotBox.appendChild(h(doc, 'p', { class: 'save-cannot-text' }, [ui.icon(doc, 'warn', 14), h(doc, 'span', { text: x.text })]));
        cannotBox.appendChild(h(doc, 'div', { class: 'save-cannot-offers' }, x.offers.map(function (offer) {
          return h(doc, 'button', { class: 'button save-cannot-offer', type: 'button', 'data-help': 'file.save-as', text: offer.text,
            on: { click: function () { choice = model.takeOffer(choice, offer); update(); } } });
        })));
      });
      if (cannot.length) blocked = true;
      if (fileBoxes.pt3) fileBoxes.pt3.tile.classList.toggle('cannot', cannot.some(function (x) { return x.id === 'pt3'; }));
      ui.clear(ready);
      // The ready check runs in steps, the page free between them
      // (UIX-023): a busy line shows and the button waits until it is drawn.
      ready.appendChild(h(doc, 'li', { class: 'ready-line ready-busy', 'data-help': 'export.ready', 'aria-live': 'polite' }, [
        h(doc, 'span', { text: t('export.busy') })
      ]));
      // The button stays where it is (it holds the focus as the dialog opens); a
      // click before the lines are drawn waits for them and goes on if they allow it.
      goButton.disabled = n === 0 || blocked;
      waiting = false;
      goButton.setAttribute('aria-busy', 'true');
      readyRun(named, choice, n, blocked, seen);
      if (options.remember) options.remember(choice);
    }

    // The ready check in hand: a newer one stops it. Drawn when it is done,
    // unless the choice has moved on.
    var current = null;
    var waiting = false;   // Export was clicked while the ready check was being made
    function readyRun(named, chosen, n, blocked, seen) {
      if (current) current.stale = true;
      var mine = { stale: false };
      current = mine;
      var done = function (checked) {
        if (mine.stale || !ready.isConnected) return;
        current = null;
        drawReady(checked, n, blocked, seen);
      };
      model.readyCheckPaced(named, chosen, view, { untitled: options.untitled, report: seen }, { stop: function () { return mine.stale || !ready.isConnected; } }).then(function (checked) {
        if (checked) done(checked);
      }, function (e) {
        done([{ text: t('export.cannot', { file: '', reason: e && e.message ? e.message : String(e) }), amber: true }]);
      });
    }

    function drawReady(checked, n, blocked, seen) {
      ui.clear(ready);
      asmFields.work.placeholder = seen.asmWork === null || seen.asmWork === undefined ? '' : String(seen.asmWork);
      // The score's writer is loading: check again once it has.
      if (seen.loading && App.load) {
        App.load(seen.loading).then(function () { if (ready.isConnected) update(); }, function () { /* said at Export */ });
      }
      // The empty .tap Address shows where the player will be loaded.
      tapFields.address.placeholder = seen.tapAddress === null || seen.tapAddress === undefined ? '' : String(seen.tapAddress);
      checked.forEach(function (line) {
        if (line.blocking) blocked = true;
        var a = { class: 'ready-line' + (line.amber ? ' amber' : '') + (line.reason ? ' ready-reason' : ''), 'data-help': line.help || (line.amber ? 'export.warn' : 'export.timing') };
        // A reason a file is off can take the focus from the tile's "Why?".
        if (line.reason) a.tabindex = '-1';
        var words = line.hear && options.hear ? h(doc, 'button', {
          // "Hear the PT3 version": the file as written, played from the top.
          class: 'ready-offer ready-hear', type: 'button', 'data-help': line.help, text: line.text,
          on: { click: function () { var heard = model.pt3Version(songNamed(), choice.target); if (heard) options.hear(heard); } }
        }) : h(doc, 'span', { text: line.text });
        ready.appendChild(h(doc, 'li', a, [
          ui.icon(doc, line.amber ? 'warn' : 'tick', 14),
          words
        ]));
      });
      // Nothing is exported until the addresses fit (game-export.md 5), and
      // the button is off when no file would be written (stems a song cannot
      // be split into): the reason is in the ready lines beside it.
      goButton.disabled = n === 0 || blocked;
      goButton.removeAttribute('aria-busy');
      if (waiting && !goButton.disabled) { waiting = false; goButton.click(); }
      waiting = false;
      track(seen, true);
    }

    // A file tile's line: what the file is, or why it is off for this song
    // (help text AC). In Simple view the last sentence of the off line
    // ("Why?") is a link that moves focus to the first reason in the ready
    // check; Pro view says the reasons are listed below.
    function drawSub(sub, f, off) {
      ui.clear(sub);
      if (f.id === 'project') { sub.textContent = t('save.tile.project.sub'); return; }
      if (!off) { sub.textContent = f.ready ? t(fmtId(f.id)) : t('export.coming'); return; }
      var text = t(off);
      var cut = view === 'simple' ? text.lastIndexOf('. ') : -1;
      if (cut < 0) { sub.textContent = text; return; }
      sub.appendChild(doc.createTextNode(text.slice(0, cut + 2)));
      sub.appendChild(h(doc, 'a', {
        class: 'tile-why', href: '#', 'data-help': off, text: text.slice(cut + 2),
        on: {
          click: function (e) {
            e.preventDefault();
            e.stopPropagation();
            var first = ready.querySelector('.ready-reason');
            if (first) { first.scrollIntoView({ block: 'nearest' }); first.focus(); }
          }
        }
      }));
    }

    function setTarget(id) {
      choice = fit(model.forTarget(choice, id));
      update();
    }
    function toggleFile(id, on) {
      choice = fit(model.toggleFile(choice, id, on));
      update();
    }

    // A group of choices drawn as a row of buttons, one of them on.
    function segmented(label, help, items) {
      return h(doc, 'div', { class: 'export-option', 'data-help': help }, [
        h(doc, 'span', { class: 'export-option-label', text: label }),
        h(doc, 'div', { class: 'segments', role: 'radiogroup', 'aria-label': label }, items)
      ]);
    }

    // The contents, for the dialog or for the Pro Export stage (options.into).
    function build(close) {
        // 1 · Where will it play?
        var targets = h(doc, 'div', { class: 'export-targets', role: 'radiogroup', 'aria-label': titles.where },
          model.TARGETS.map(function (x) {
            var b = h(doc, 'button', {
              class: 'tile target', type: 'button', role: 'radio', 'data-help': x.help,
              on: { click: function () { setTarget(x.id); } }
            }, [
              h(doc, 'span', { class: 'tile-title', text: t(x.help) }),
              h(doc, 'span', { class: 'tile-sub', text: t(x.help + '.sub') })
            ]);
            targetButtons[x.id] = b;
            return b;
          }));

        // 3 · Files, in their groups
        var groups = ['project', 'spectrum', 'other', 'listen'].map(function (g) {
          // .xay is shown in Pro view only (help text AF).
          var tiles = model.FILES.filter(function (f) { return f.group === g && model.shown(f.id, view); }).map(function (f) {
            var input = h(doc, 'input', { type: 'checkbox', class: 'tile-check', on: { change: function () { toggleFile(f.id, input.checked); } } });
            // Switched off for this song on this target (PT3 when it cannot
            // play the song exactly, help text AC); the reasons are in the
            // ready check. Kept up to date in update(), as the target changes.
            var off = model.offFor(f.id, song, choice.target);
            var sub = h(doc, 'span', { class: 'tile-sub' });
            var tile = h(doc, 'label', { class: 'tile file' + (f.ready ? '' : ' coming') + (off ? ' off' : ''), 'data-help': off || fmtId(f.id) }, [
              input,
              h(doc, 'span', { class: 'tile-ext', text: f.id === 'project' ? t('save.tile.project') : f.id === 'stems' ? t('export.stems') : f.ext === '.mid' ? 'MIDI' : f.id === 'wav' || f.id === 'mp3' ? f.id.toUpperCase() : f.ext }),
              sub
            ]);
            fileBoxes[f.id] = { input: input, tile: tile, sub: sub };
            return tile;
          });
          // The Project file sits first, on a row of its own, with no heading (board SaveAsDesktop).
          if (g === 'project') return h(doc, 'div', { class: 'export-group export-project' }, [h(doc, 'div', { class: 'export-files' }, tiles)]);
          return h(doc, 'div', { class: 'export-group' }, [
            h(doc, 'div', { class: 'export-group-name', text: t('export.group.' + g) }),
            h(doc, 'div', { class: 'export-files' }, tiles)
          ]);
        });

        // WAV's own choices, under the files when WAV is ticked.
        var choiceButton = function (attr, value, text, set) {
          var a = {};
          a.class = 'segment'; a.type = 'button'; a.role = 'radio'; a['data-' + attr] = String(value); a.text = text;
          a.on = { click: function () { set(value); } };
          return h(doc, 'button', a);
        };
        // Only WAV's own choice changes; the .asm and .tap details stay.
        var setWav = function (key) {
          return function (value) {
            var w = {};
            w[key] = value;
            choice = model.setWav(choice, w);
            update();
          };
        };
        loopFields = ui.wavLoopFields(doc, choice.wav, function (w) {
          choice = model.setWav(choice, w);
          update();
          if (options.wavLoop) options.wavLoop(choice.wav);
        }, function (w) { return model.wavSeconds(song, w, choice.target); });
        wavDetails = h(doc, 'div', { class: 'export-wav' }, [
          segmented(t('export.wav.bits'), 'export.wav.bits', [16, 24].map(function (b) { return choiceButton('bits', b, String(b), setWav('bits')); })),
          loopFields.element
        ]);

        // Stems' own choice (FMT-027): a WAV per part or per chip channel.
        stemDetails = h(doc, 'div', { class: 'export-wav export-stems' }, [
          segmented(t('export.stems.by'), 'export.stems.by', ['part', 'channel'].map(function (by) {
            return choiceButton('stems', by, t('export.stems.' + by), function (v) { choice = model.setStems(choice, v); update(); });
          }))
        ]);

        // The .asm tile's details row (game-export.md section 2), shown
        // while .asm is ticked.
        var setAsm = function (changes) { choice = model.setAsm(choice, changes); update(); };
        // A typed field of a details row: the .asm's (tile 'asm') or the .tap's.
        var typed = function (tile, key, width, words) {
          var wordId = words || 'export.asm.' + key;
          var fields = tile === 'tap' ? tapFields : asmFields;
          var input = h(doc, 'input', {
            class: 'field export-asm-field value-field', type: 'text', id: 'export-' + tile + '-' + key, spellcheck: 'false', autocomplete: 'off',
            'data-help': wordId, size: String(width),
            on: { input: function () { var c = {}; c[key] = input.value; if (tile === 'tap') setTap(c); else setAsm(c); } }
          });
          input.value = tile === 'tap' ? model.cleanTap(choice.tap)[key] : choice.asm[key];
          fields[key] = input;
          return h(doc, 'div', { class: 'export-option', 'data-help': wordId }, [
            h(doc, 'label', { class: 'export-option-label', for: 'export-' + tile + '-' + key, text: t(wordId) }),
            input
          ]);
        };
        var field = function (key, width, words) { return typed('asm', key, width, words); };
        var setTap = function (changes) { choice = model.setTap(choice, changes); update(); };
        // Each file's group of boxes starts with its file ending, as its
        // ready check lines do, so the .tap's and the .asm's Song address
        // never look alike (help text, under export.form.one-tape).
        var endingOf = function (id) {
          var f = model.FILES.filter(function (x) { return x.id === id; })[0];
          return h(doc, 'span', { class: 'export-details-ext', text: f.ext });
        };
        // The .tap tile's details row (game-export.md section 2): the .asm
        // tile's Address and Song address, empty for the usual place.
        tapDetails = h(doc, 'div', { class: 'export-wav export-tap' }, [
          endingOf('tap'),
          typed('tap', 'address', 7, 'export.asm.address'),
          typed('tap', 'songAddress', 7, 'export.asm.song-address')
        ]);
        // What to export and who the player is built for (game-export.md
        // section 2, help text S.5): "Label · First / Second / Third".
        var choices = function (wordId, attr, key, values) {
          var words = t(wordId).split(' · ');
          var names = (words[1] || '').split(' / ');
          return segmented(words[0], wordId, values.map(function (v, i) {
            return choiceButton(attr, v, names[i] || v, function (x) { var c = {}; c[key] = x; setAsm(c); });
          }));
        };
        asmFields.binary = h(doc, 'input', { type: 'checkbox', class: 'export-asm-binary', id: 'export-asm-binary',
          on: { change: function () { setAsm({ binary: asmFields.binary.checked }); } } });
        // A player kept in read-only memory (help text export.rom-safe): off unless ticked.
        asmFields.romSafe = h(doc, 'input', { type: 'checkbox', class: 'export-asm-rom-safe', id: 'export-asm-rom-safe',
          on: { change: function () { setAsm({ romSafe: asmFields.romSafe.checked }); } } });
        // Steady chip timing (help text CA, board desktop-220): off unless ticked,
        // its help line under it; one help id on both, so the hover card sits
        // beside them and covers neither.
        asmFields.steady = h(doc, 'input', { type: 'checkbox', class: 'export-asm-steady', id: 'export-asm-steady',
          on: { change: function () { setAsm({ steady: asmFields.steady.checked }); } } });
        asmDetails = h(doc, 'div', { class: 'export-wav export-asm' }, [
          endingOf('asm'),
          h(doc, 'label', { class: 'export-option', 'data-help': 'export.asm.binary', for: 'export-asm-binary' }, [
            asmFields.binary,
            h(doc, 'span', { class: 'export-option-label', text: t('export.asm.binary') })
          ]),
          h(doc, 'div', { class: 'export-steady', 'data-help': 'export.game.steady' }, [
            h(doc, 'label', { class: 'export-option', for: 'export-asm-steady' }, [
              asmFields.steady,
              h(doc, 'span', { class: 'export-option-label', text: t('export.game.steady') })
            ]),
            h(doc, 'p', { class: 'export-steady-help', text: t('export.game.steady-help') })
          ]),
          h(doc, 'label', { class: 'export-option', 'data-help': 'export.rom-safe', title: t('export.rom-safe-help'), for: 'export-asm-rom-safe' }, [
            asmFields.romSafe,
            h(doc, 'span', { class: 'export-option-label', text: t('export.rom-safe') })
          ]),
          field('address', 7),
          // Memory bank · None / 4 / 6, then the part in main memory (help text AO).
          segmented(t('export.bank'), 'export.bank', ['none', '4', '6'].map(function (b) {
            return choiceButton('bank', b, b === 'none' ? t('export.bank.none') : b, function (v) { setAsm({ bank: v }); });
          })),
          asmFields.stubRow = field('stubAddress', 7, 'export.bank.stub'),
          field('work', 7),
          field('prefix', 8),
          field('songAddress', 7, 'export.asm.song-address'),
          choices('export.asm.what', 'what', 'what', ['both', 'player', 'data']),
          asmFields.playerFor = choices('export.asm.player-for', 'player-for', 'playerFor', ['song', 'any'])
        ]);

        cannotBox = h(doc, 'div', { class: 'save-cannot', role: 'alert', hidden: true });
        ready = h(doc, 'ul', { class: 'ready-lines', 'aria-live': 'polite' });
        nameField = h(doc, 'input', {
          class: 'field export-name', type: 'text', id: 'export-name', spellcheck: 'false', autocomplete: 'off', 'data-help': 'export.filename',
          on: { input: function () { name = nameField.value; update(); } }
        });
        nameField.value = baseName();
        goButton = h(doc, 'button', {
          class: 'button primary big export-go', type: 'button', 'data-help': 'export.go',
          on: {
            click: function () {
              if (goButton.getAttribute('aria-busy') === 'true') { waiting = true; return; }
              var named = songNamed();
              var c = choice;
              close();
              if (options.go) options.go(named, c);
            }
          }
        }, [ui.icon(doc, 'export', 16), h(doc, 'span', { class: 'label' })]);

        var parts = [h(doc, 'div', { class: 'export-body' }, [
          h(doc, 'div', { class: 'export-main' }, [
            h(doc, 'div', { class: 'export-step', 'data-help': 'export.where', text: titles.where }),
            targets,
            h(doc, 'div', { class: 'export-step', 'data-help': 'export.files', text: titles.files })
            // The .asm details row under the Spectrum files, where its tile is.
            // The Project file first; the .asm details row under the Spectrum
            // files, where its tile is; the save.cannot box under Other tools,
            // where the .pt3 tile is (board SaveCannot).
          ].concat([groups[0], groups[1], tapDetails, asmDetails, groups[2], cannotBox], groups.slice(3), [wavDetails, stemDetails])),
          h(doc, 'div', { class: 'export-side' }, [
            h(doc, 'div', { class: 'export-step', 'data-help': 'export.ready', text: t('export.ready') }),
            ready,
            h(doc, 'label', { class: 'export-label', for: 'export-name', text: t('export.filename') }),
            nameField,
            // On a phone the dialog helper pins this row to the foot of the sheet.
            h(doc, 'div', { class: 'dialog-buttons export-foot' }, [goButton]),
            h(doc, 'div', { class: 'export-yours', 'data-help': 'export.yours' }, [
              h(doc, 'div', { class: 'export-yours-title', text: t('export.yours') }),
              h(doc, 'p', { class: 'export-yours-text', text: t('export.yours.body') })
            ])
          ])
        ])];
        // Drawn with the choice in place.
        update();
        return parts;
    }

    if (options.into) {
      // The Pro Export stage: the same contents in a panel, no close button;
      // Export leaves it open, so the next export is one click away.
      var panel = h(doc, 'section', { class: 'export-stage-panel', 'aria-label': t('save.title', { song: song.title || options.untitled }) }, [
        h(doc, 'h2', { class: 'export-stage-title', text: t('save.title', { song: song.title || options.untitled }) })
      ].concat(build(function () { /* a stage is not closed */ })));
      ui.clear(options.into);
      options.into.appendChild(panel);
      return { close: function () { ui.clear(options.into); } };
    }
    return ui.openDialog(root, {
      name: t('save.title', { song: song.title || options.untitled }), cls: 'export',
      closeLabel: t('common.close'), closeHelp: 'export.go',
      escape: function (close) { close(); },
      build: build
    });
  }

  ui.showExport = showExport;
  ui.wavLoopFields = wavLoopFields;
})();
