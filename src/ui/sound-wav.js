// SPDX-License-Identifier: GPL-3.0-or-later
// Save this sound as a WAV (SND-030; boards desktop-75, desktop-76, tablet-54, tablet-55, phone-52,
// phone-53; help text BW.3 and BW.4): the small box a sound's menu opens. Simple: the note, the length
// and the machine. Pro adds a range of notes (one file each) and the least length of a sound that
// loops. Hear plays the sound as it will be saved; Save writes one stereo WAV, or one file for each
// note of a range. The workings are in sound-wav-model.js. Loaded with the soundTools group (NFR-008).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  ui.soundTools = ui.soundTools || {};

  var DOWNLOAD_GAP = 200;   // as the Export dialog's downloads (export-model.js): Chromium drops faster ones
  var kept = null;          // the choice as it was left, for the next time the box opens

  function trim(n) { return String(Math.round(n * 100) / 100); }

  // o: {
  //   doc, store, host ({ transport, root, adapter() -> Promise of the platform adapter }),
  //   view: 'simple' | 'pro', source (sound-wav-model's: { kind, name, sound | sample, ornament }),
  //   sub (the words under the title)
  // }
  function soundWav(o) {
    var doc = o.doc, store = o.store, host = o.host || {};
    var h = ui.h, t = ui.t, model = ui.soundWavModel;
    var view = o.view === 'pro' ? 'pro' : 'simple';
    var pro = view === 'pro';
    var word = function (id, v) { return t(id, v || null, view); };
    var source = o.source;
    var c = model.clean(kept);
    var box = {};
    var hearing = null;
    var root = host.root || doc.getElementById('app') || doc.body;
    var layout = store.state.layoutClass || 'desktop';

    function stopHearing() {
      if (hearing) { doc.defaultView.clearTimeout(hearing); hearing = null; }
    }
    function hear(note) {
      if (!host.transport || !host.transport.soundFrames) return;
      var cc = model.clean(c);
      var frames = model.framesOf(source, note === undefined ? (cc.mode === 'range' ? cc.from : cc.note) : note, cc);
      host.transport.soundFrames(frames, model.machineInfo(cc.machine).rate);
    }

    function stepper(label, key, lo, hi, step, text, plays, help) {
      var value = h(doc, 'output', { class: 'soundwav-value', 'aria-live': 'off' });
      var less = h(doc, 'button', { class: 'button soundwav-step', type: 'button', 'aria-label': label + ' -', 'data-help': help,
        on: { click: function () { c[key] = c[key] - step; if (key === 'to' && c.to < c.from) c.from = c.to; c = model.clean(c); refresh(); if (plays) hear(c[key]); } } }, [ui.icon(doc, 'minus', 14)]);
      var more = h(doc, 'button', { class: 'button soundwav-step', type: 'button', 'aria-label': label + ' +', 'data-help': help,
        on: { click: function () { c[key] = c[key] + step; c = model.clean(c); refresh(); if (plays) hear(c[key]); } } }, [ui.icon(doc, 'plus', 14)]);
      var el = h(doc, 'span', { class: 'soundwav-stepper', 'data-key': key }, [less, value, more]);
      el.draw = function () {
        value.textContent = text(c[key]);
        less.disabled = c[key] <= lo(); more.disabled = c[key] >= hi();
      };
      return el;
    }
    var noteText = function (n) { return model.noteName(n, pro); };
    // The range's two ends keep in order: the end moved pushes the other along.
    var steppers = {};
    function refresh() {
      c = model.clean(c);
      kept = c;
      Object.keys(steppers).forEach(function (k) { steppers[k].draw(); });
      if (box.oneBtn) {
        box.oneBtn.setAttribute('aria-checked', String(c.mode === 'one'));
        box.rangeBtn.setAttribute('aria-checked', String(c.mode === 'range'));
        box.noteRow.hidden = c.mode !== 'one';
        box.rangeRow.hidden = c.mode !== 'range';
      }
      var rate = model.machineInfo(c.machine).rate;
      box.slider.value = String(c.length);
      box.lengthText.textContent = pro ? word('soundwav.seconds', { s: c.length.toFixed(2), frames: Math.round(c.length * rate) })
        : (c.length === 1 ? t('soundwav.seconds.one') : word('soundwav.seconds', { n: trim(c.length) }));
      Object.keys(box.machines).forEach(function (m) { box.machines[m].setAttribute('aria-checked', String(m === c.machine)); });
      var p = model.plan(source, c);
      if (p.files === 1) {
        box.summary.textContent = t('soundwav.file', { name: model.fileName(source.name, p.notes[0], pro), size: Math.max(1, Math.round(p.eachBytes / 1024)) });
      } else if (pro && layout !== 'phone') {
        box.summary.textContent = t('soundwav.files-pro', {
          n: p.files, first: model.fileName(source.name, p.notes[0], pro), last: model.fileName(source.name, p.notes[p.files - 1], pro),
          rate: '44,100', size: (p.totalBytes / 1048576).toFixed(1)
        });
      } else {
        box.summary.textContent = t('soundwav.files-short', { n: p.files, size: (p.totalBytes / 1048576).toFixed(1) });
      }
    }

    function adapter() { return host.adapter ? host.adapter() : (App.platform && App.platform.ready ? App.platform.ready() : Promise.reject(new Error('no files'))); }
    function wait(ms) { return new Promise(function (r) { doc.defaultView.setTimeout(r, ms); }); }
    function say(text) { store.set({ notice: text }); }
    var saving = false;
    function save(close) {
      if (saving) return;
      var cc = model.clean(c);
      var notes = model.notesOf(cc);
      saving = true;
      box.save.disabled = true;
      var finish = function (ok, text) { saving = false; box.save.disabled = false; if (text) say(text); if (ok) close(); };
      adapter().then(function (a) {
        var info = a.appInfo ? a.appInfo() : {};
        // Several files: the folder is asked for first, while the click still counts.
        var asking = notes.length > 1 && info.folders && a.chooseFolder ? a.chooseFolder() : Promise.resolve(null);
        return asking.then(function (chosen) {
          if (chosen && chosen.cancelled) { finish(false); return; }
          var folder = chosen && chosen.ok ? chosen : null;
          var files = [];
          var chain = Promise.resolve();
          notes.forEach(function (n) {
            chain = chain.then(function () { return wait(0); }).then(function () {
              var r = model.write(source, n, cc, pro);
              if (!r.ok) throw new Error(r.error);
              files.push(r);
            });
          });
          return chain.then(function () {
            if (files.length === 1) {
              return a.saveFile(files[0].name, files[0].bytes, { accept: ['.wav'], description: 'WAV', kind: 'export' }).then(function (r) {
                if (r.cancelled) { finish(false); return; }
                if (!r.ok) { finish(false, t('soundwav.failed', { why: r.error || '' })); return; }
                finish(true, t('soundwav.saved', { n: 1 }));
              });
            }
            var each = files.reduce(function (p, f, i) {
              return p.then(function (ok) {
                if (!ok) return false;
                if (folder) return a.saveInFolder(folder.handle, f.name, f.bytes).then(function (r) { return r.ok; });
                return (i ? wait(DOWNLOAD_GAP) : Promise.resolve()).then(function () { return a.saveFile(f.name, f.bytes, { forceDownload: true }); }).then(function (r) { return r.ok; });
              });
            }, Promise.resolve(true));
            return each.then(function (ok) {
              finish(ok, ok ? t('soundwav.saved', { n: files.length }) : t('soundwav.failed', { why: '' }));
            });
          });
        });
      }).then(null, function (e) { finish(false, t('soundwav.failed', { why: e && e.message ? e.message : String(e) })); });
    }

    return ui.openDialog(root, {
      name: word('soundwav.title'), cls: 'soundwav ' + view,
      closeLabel: t('fromnotes.close'), closeHelp: 'soundwav.title',
      escape: function (close) { stopHearing(); if (host.transport && host.transport.stop) host.transport.stop(); close(); },
      build: function (close) {
        var rows = [];
        var v = o.subValues || null;
        rows.push(h(doc, 'p', { class: 'dialog-sub soundwav-sub', text: v ? (pro && !v.nn ? v.sound : word('soundwav.sound', v)) : (o.sub || '') }));
        var row = function (label, body, cls, help) {
          return h(doc, 'div', { class: 'soundwav-row ' + (cls || ''), 'data-help': help || null }, [h(doc, 'span', { class: 'soundwav-label', text: label }), h(doc, 'div', { class: 'soundwav-body' }, body)]);
        };
        // Notes (Pro): one or a range.
        if (pro) {
          box.oneBtn = h(doc, 'button', { class: 'segment', type: 'button', role: 'radio', 'data-help': 'soundwav.one', text: word('soundwav.one'), on: { click: function () { c.mode = 'one'; refresh(); } } });
          box.rangeBtn = h(doc, 'button', { class: 'segment', type: 'button', role: 'radio', 'data-help': 'soundwav.range', text: word('soundwav.range'), on: { click: function () { c.mode = 'range'; refresh(); } } });
          rows.push(row(word('soundwav.notes'), [h(doc, 'div', { class: 'segments', role: 'radiogroup', 'aria-label': word('soundwav.notes') }, [box.oneBtn, box.rangeBtn])], 'soundwav-notes', 'soundwav.range'));
        }
        steppers.note = stepper(word('soundwav.note'), 'note', function () { return model.NOTE_LOW; }, function () { return model.NOTE_HIGH; }, 1, noteText, true, 'soundwav.note');
        box.noteRow = h(doc, 'div', { class: 'soundwav-noterow' }, [steppers.note, h(doc, 'span', { class: 'soundwav-hint', text: word('soundwav.note-hint') })]);
        steppers.from = stepper(word('soundwav.from'), 'from', function () { return model.NOTE_LOW; }, function () { return model.NOTE_HIGH; }, 1, noteText, true, 'soundwav.range');
        steppers.to = stepper(word('soundwav.to'), 'to', function () { return model.NOTE_LOW; }, function () { return model.NOTE_HIGH; }, 1, noteText, true, 'soundwav.range');
        box.rangeRow = h(doc, 'div', { class: 'soundwav-rangerow' }, [
          h(doc, 'span', { class: 'soundwav-small', text: word('soundwav.from') }), steppers.from,
          h(doc, 'span', { class: 'soundwav-small', text: word('soundwav.to') }), steppers.to
        ]);
        box.rangeRow.hidden = true;
        if (pro) {
          rows.push(h(doc, 'div', { class: 'soundwav-row soundwav-notesrow' }, [h(doc, 'span', { class: 'soundwav-label' }), h(doc, 'div', { class: 'soundwav-body' }, [box.noteRow, box.rangeRow])]));
        } else {
          rows.push(row(word('soundwav.note'), [box.noteRow, box.rangeRow], 'soundwav-notesrow', 'soundwav.note'));
        }
        // Length
        box.slider = h(doc, 'input', { class: 'slider soundwav-length', type: 'range', min: model.LENGTH.min, max: model.LENGTH.max, step: model.LENGTH.step, value: c.length,
          'aria-label': word('soundwav.length'), 'data-help': 'soundwav.length',
          on: { input: function () { c.length = Number(box.slider.value); refresh(); } } });
        box.lengthText = h(doc, 'span', { class: 'soundwav-lengthtext' });
        rows.push(row(word('soundwav.length'), [box.slider, box.lengthText], 'soundwav-lengthrow', 'soundwav.length'));
        // Looping sounds, at least (Pro)
        if (pro) {
          steppers.loopMin = stepper(word('soundwav.loop-min'), 'loopMin', function () { return model.LOOP.min; }, function () { return model.LOOP.max; }, model.LOOP.step,
            function (v) { return v.toFixed(2) + ' s'; }, false, 'soundwav.loop-min');
          rows.push(row(word('soundwav.loop-min'), [steppers.loopMin, h(doc, 'p', { class: 'soundwav-loopnote', text: word('soundwav.loop-note') })], 'soundwav-looprow', 'soundwav.loop-min'));
        }
        // Machine
        box.machines = {};
        // The machines the table lists, each by its own word.
        var mgroup = h(doc, 'div', { class: 'segments', role: 'radiogroup', 'aria-label': word('soundwav.machine') }, App.core.machines.listed().map(function (r) {
          return { id: r.id, key: 'soundwav.' + r.id.toLowerCase() };
        }).map(function (m) {
          var info = model.machineInfo(m.id);
          box.machines[m.id] = h(doc, 'button', { class: 'segment', type: 'button', role: 'radio', 'data-machine': m.id, 'data-help': 'soundwav.machine',
            text: word(m.key, { clock: info.mhz }), on: { click: function () { c.machine = m.id; refresh(); } } });
          return box.machines[m.id];
        }));
        rows.push(row(word('soundwav.machine'), [mgroup], 'soundwav-machinerow', 'soundwav.machine'));
        box.summary = h(doc, 'p', { class: 'soundwav-summary', role: 'status' });
        rows.push(box.summary);
        var hearButton = h(doc, 'button', { class: 'button hear-it soundwav-hear', type: 'button', 'data-help': 'soundwav.hear', on: { click: function () { hear(); } } },
          [ui.icon(doc, 'play', 12), h(doc, 'span', { text: word('soundwav.hear') })]);
        box.save = h(doc, 'button', { class: 'button primary soundwav-save', type: 'button', 'data-help': 'soundwav.save', on: { click: function () { save(close); } } },
          [ui.icon(doc, 'download', 14), h(doc, 'span', { text: word('soundwav.save') })]);
        var cancel = h(doc, 'button', { class: 'button soundwav-cancel', type: 'button', text: word('soundwav.cancel'),
          on: { click: function () { if (host.transport && host.transport.stop) host.transport.stop(); close(); } } });
        rows.push(h(doc, 'div', { class: 'dialog-buttons soundwav-buttons' }, [hearButton, h(doc, 'span', { class: 'grow' }), cancel, box.save]));
        refresh();
        return rows;
      }
    });
  }

  ui.soundTools.soundWav = soundWav;
})();
