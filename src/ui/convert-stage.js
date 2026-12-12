// SPDX-License-Identifier: GPL-3.0-or-later
// The Pro Convert stage (UIX-022; boards desktop-47 to 49, tablet-28 to 30): three views of one stage.
//   Import report: what the last import did, in three groups, kept with the song.
//   Chip: AY or YM, the clock of a release 1 machine, notes kept in tune; each chip can be heard before the
//         switch; the switch is one step of undo.
//   Samples (a song that came from a MOD file): each sample beside the chip sound it became, with play buttons
//         for both, and Swap to choose another sound.
// The workings are in convert-model.js. Loaded on first use (NFR-008).
//
//   App.ui.createConvertStage(doc, store, { transport, bringIn(), mySounds() -> Promise of the My sounds list })
//     -> { element, update(state, changed), stale() }
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var SVG = 'http://www.w3.org/2000/svg';

  var TABS = ['report', 'chip', 'samples'];
  var SWAP_TABS = ['closest', 'library', 'mine'];

  function createConvertStage(doc, store, options) {
    var h = ui.h, t = ui.t, model = ui.convertModel;
    var o = options || {};
    var win = doc.defaultView;

    var choice = null;          // the chip view's choice: { chip, machine, retune }
    var choiceFor = null;       // the song the choice was made for
    var hearing = false;        // a chip is being heard
    var selected = 0;           // the sample number picked in the samples view
    var swapTab = 'closest';
    var query = '';
    var find = '';
    var picked = null;          // the candidate key picked in the swap panel
    var mine = [];              // the My sounds list, as far as this browser keeps it
    var mineRead = false;
    var audio = null;           // { ctx, source, n } while a sample plays
    var stale = true;

    function song() { return store.state.song; }
    function rows() { return model.sampleRows(song()); }
    function tabs() { return rows().length ? TABS : TABS.slice(0, 2); }
    function tab() { var want = store.state.convertTab; return tabs().indexOf(want) !== -1 ? want : 'report'; }
    function setTab(name) { store.set({ convertTab: name }); }

    // ---- small drawing helpers
    function icon(name, size) { return ui.icon(doc, name, size || 14); }
    function svgOf(w, hgt, cls) {
      var svg = doc.createElementNS(SVG, 'svg');
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + hgt);
      svg.setAttribute('class', cls || 'convert-wave');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      return svg;
    }
    function pathOf(svg, d) {
      var p = doc.createElementNS(SVG, 'path');
      p.setAttribute('d', d);
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke', 'currentColor');
      p.setAttribute('stroke-width', '1.4');
      svg.appendChild(p);
    }
    function sampleWave(row, w, hgt) {
      var svg = svgOf(w, hgt, 'convert-wave convert-wave-sample');
      var peaks = model.peaks(row, Math.floor(w / 2));
      var mid = hgt / 2;
      var d = peaks.map(function (p, i) { return 'M' + (i * 2 + 1) + ' ' + (mid - p[1] * (mid - 1)).toFixed(1) + 'V' + (mid - p[0] * (mid - 1) + 0.5).toFixed(1); }).join('');
      pathOf(svg, d || 'M0 ' + mid + 'H' + w);
      return svg;
    }
    function soundWave(row, w, hgt) {
      var svg = svgOf(w, hgt, 'convert-wave convert-wave-sound');
      var d = '';
      if (row.part !== 'drums') {
        try { d = ui.soundsModel.wavePath(model.entryOf(song(), row).sound, w, hgt); } catch { d = ''; }
      }
      pathOf(svg, d || 'M0 ' + hgt / 2 + 'H' + w);
      return svg;
    }

    // ---- hearing
    function stopSample() {
      if (!audio) return;
      try { audio.source.stop(); } catch { /* already ended */ }
      audio = null;
    }
    // The line over the playing sample's wave moves from its start to its end as it is heard.
    function moveSampleHead() {
      var a = audio;
      if (!a || !a.head || !a.head.isConnected) return;
      var f = Math.max(0, Math.min(1, (a.ctx.currentTime - a.t0) / a.span));
      a.head.style.left = (100 * f) + '%';
      win.requestAnimationFrame(moveSampleHead);
    }
    function playSample(row) {
      var bytes = model.pcmBytes(row);
      if (!bytes || !bytes.length) return;
      if (store.state.playing && o.transport) o.transport.stop();
      var AC = win.AudioContext || win.webkitAudioContext;
      if (!AC) return;
      stopSample();
      var ctx = new AC();
      var buffer = ctx.createBuffer(1, bytes.length, model.PCM_RATE);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < bytes.length; i++) data[i] = bytes[i] / 127;
      var source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      var mark = { ctx: ctx, source: source, n: row.n, t0: 0, span: bytes.length / model.PCM_RATE, head: null };
      source.onended = function () { if (audio === mark) { audio = null; try { ctx.close(); } catch { /* closed */ } store.set({ notice: '' }); if (live) draw(); } };
      audio = mark;
      source.start();
      mark.t0 = ctx.currentTime;
      store.set({ notice: t('convert.samples.playing', { name: row.name || String(row.n) }) });
      draw();
    }
    // A chip sound heard: a melodic part's sound on a note of its range, or a drum hit.
    function playSound(row, cand) {
      if (!o.transport) return;
      stopSample();
      if (row.part === 'drums') {
        o.transport.soundDrums([{ row: 0, drum: cand ? cand.drum : row.drum || 'snare' }], 2);
        return;
      }
      var entry = cand ? cand.entry : model.entryOf(song(), row);
      var trial = JSON.parse(JSON.stringify(song()));
      ui.soundsModel.useSound(trial, row.part, entry);
      o.transport.soundParts(ui.soundsModel.previewParts(trial, row.part, entry), ui.soundsModel.HEAR_STEPS, trial);
    }

    // ---- the Import report view
    function reportView() {
      var report = song().importReport;
      var box = h(doc, 'div', { class: 'convert-report' });
      if (!report) {
        box.appendChild(h(doc, 'p', { class: 'convert-empty', text: t('convert.report.empty') }));
        return box;
      }
      var cards = h(doc, 'div', { class: 'convert-cards' });
      model.groups(report).forEach(function (g) {
        var card = h(doc, 'section', { class: 'convert-card', 'data-group': g.id, role: 'document', 'aria-label': g.title, 'data-help': 'convert.report.' + g.id }, [
          h(doc, 'h3', { class: 'convert-card-title' }, [h(doc, 'span', { text: g.title }), h(doc, 'span', { class: 'convert-count', text: String(g.lines.length) })])
        ]);
        var list = h(doc, 'ul', { class: 'convert-lines' });
        g.lines.forEach(function (line) {
          list.appendChild(h(doc, 'li', { class: 'convert-line' }, [
            h(doc, 'span', { class: 'convert-mark ' + g.id, 'aria-hidden': 'true', text: g.id === 'in' ? '⇥' : g.id === 'changed' ? '⇄' : '–' }),
            h(doc, 'span', { text: line })
          ]));
        });
        if (!g.lines.length) list.appendChild(h(doc, 'li', { class: 'convert-line convert-none', text: t('convert.report.nothing') }));
        card.appendChild(list);
        cards.appendChild(card);
      });
      box.appendChild(cards);
      box.appendChild(h(doc, 'p', { class: 'convert-note', text: t('convert.report.kept') }));
      return box;
    }

    // ---- the Chip view
    function currentChoice() {
      if (choiceFor !== song().target || !choice) {
        var tg = song().target;
        choice = { chip: tg.chipType[0], machine: tg.machine, retune: true };
        choiceFor = song().target;
      }
      return choice;
    }
    function chipName(c) { return t(App.core.chips.chip(c).strings.name); }
    function machineName(m) { return t('convert.machine.' + m); }
    function chipView() {
      var c = currentChoice();
      var now = song().target.chipType[0];
      var box = h(doc, 'div', { class: 'convert-chip' });
      var result;
      try { result = model.chipResult(song(), c); } catch { result = null; }
      var plan = result ? model.chipPlan(song(), c, result) : null;
      function chipCard(id) {
        var on = c.chip === id;
        var card = h(doc, 'div', { class: 'convert-chip-card' + (on ? ' selected' : '') }, [
          h(doc, 'button', {
            class: 'convert-radio', type: 'button', role: 'radio', 'aria-checked': String(on), 'data-chip': id, 'data-help': 'top.chip',
            on: { click: function () { c.chip = id; draw(); } }
          }, [
            h(doc, 'span', { class: 'convert-radio-dot', 'aria-hidden': 'true' }), icon('chip', 16), h(doc, 'span', { class: 'convert-chip-name', text: chipName(id) }),
            id === now ? h(doc, 'span', { class: 'convert-now', text: t('convert.chip.now') }) : null
          ]),
          h(doc, 'p', { class: 'convert-chip-text', text: t(App.core.chips.chip(id).strings.text) }),
          h(doc, 'button', { class: 'button convert-hear', type: 'button', 'data-hear': id, 'data-help': 'convert.chip.hear', on: { click: function () { hear(id); } } },
            [icon('play', 12), h(doc, 'span', { text: t('convert.chip.hear', { chip: chipName(id) }) })])
        ]);
        return card;
      }
      box.appendChild(h(doc, 'h3', { class: 'convert-section', text: t('convert.chip.title') }));
      box.appendChild(h(doc, 'div', { class: 'convert-chip-cards', role: 'radiogroup', 'aria-label': t('convert.chip.title') }, App.core.chips.live().map(function (r) { return chipCard(r.id); })));
      var clockBox = h(doc, 'div', { class: 'convert-panel convert-clock', 'data-help': 'convert.chip.clock' }, [
        h(doc, 'h3', { class: 'convert-section', id: 'convert-clock-label', text: t('convert.chip.clock') }),
        h(doc, 'div', { class: 'convert-clock-options', role: 'radiogroup', 'aria-labelledby': 'convert-clock-label' }, model.clocks().map(function (k) {
          return h(doc, 'button', {
            class: 'segment convert-clock-option', type: 'button', role: 'radio', 'aria-checked': String(c.machine === k.machine), 'data-machine': k.machine,
            text: t('convert.chip.clock.option', { clock: k.mhz, machine: machineName(k.machine) }),
            on: { click: function () { c.machine = k.machine; draw(); } }
          });
        }))
      ]);
      var retune = h(doc, 'input', { type: 'checkbox', id: 'convert-retune', class: 'convert-retune', role: 'switch', on: { change: function () { c.retune = retune.checked; draw(); } } });
      retune.checked = !!c.retune;
      var retuneNote = '';
      if (!c.retune) {
        retuneNote = plan && plan.pitch ? t(plan.pitch > 0 ? 'convert.chip.retune.off.higher' : 'convert.chip.retune.off.lower', { cents: Math.round(Math.abs(plan.pitch)) }) : t('convert.chip.retune.off.same');
      }
      clockBox.appendChild(h(doc, 'div', { class: 'convert-retune-row', 'data-help': 'convert.chip.retune' }, [
        retune,
        h(doc, 'label', { for: 'convert-retune' }, [h(doc, 'span', { class: 'convert-retune-title', text: t('convert.chip.retune') }), retuneNote ? h(doc, 'span', { class: 'convert-retune-note', text: retuneNote }) : null])
      ]));
      var change = h(doc, 'div', { class: 'convert-panel convert-changes', 'data-help': 'convert.chip.changes' }, [
        h(doc, 'h3', { class: 'convert-section', text: t('convert.chip.changes') })
      ]);
      var list = h(doc, 'ul', { class: 'convert-lines' });
      if (plan) plan.items.forEach(function (it) {
        list.appendChild(h(doc, 'li', { class: 'convert-line' }, [
          h(doc, 'span', { class: 'convert-mark ' + (it.kind === 'change' ? 'changed' : 'left-out'), 'aria-hidden': 'true', text: it.kind === 'change' ? '⇄' : '–' }),
          h(doc, 'span', { text: t(it.id, it.values) })
        ]));
      });
      change.appendChild(list);
      box.appendChild(h(doc, 'div', { class: 'convert-chip-lower' }, [clockBox, change]));
      var go = h(doc, 'button', {
        class: 'button primary convert-switch', type: 'button', 'data-help': 'convert.chip.switch', disabled: !plan || !plan.changes,
        text: t('convert.chip.switch', { chip: chipName(c.chip) }), on: { click: function () { applyChip(); } }
      });
      box.appendChild(h(doc, 'div', { class: 'convert-switch-row' }, [go, h(doc, 'span', { class: 'convert-note', text: t('convert.chip.switch.note') })]));
      return box;
    }
    // Each chip heard on its own: the song as it would be on that chip, at the clock picked.
    function hear(chipId) {
      if (!o.transport || !o.transport.playTrial) return;
      var c = currentChoice();
      if (store.state.playing) o.transport.stop();
      stopSample();
      var result = model.chipResult(song(), { chip: chipId, machine: c.machine, retune: c.retune });
      hearing = true;
      o.transport.playTrial(result.song);
    }
    function applyChip() {
      var c = currentChoice();
      var result = model.chipResult(song(), c);
      store.edit(function (s) {
        Object.keys(result.song).forEach(function (key) { s[key] = result.song[key]; });
        return true;
      }, null, { id: 'convert.chip.step' });
      store.set({ notice: t('convert.chip.done', { chip: chipName(c.chip), clock: model.mhz(App.core.machines.chipClock(c.machine)) }) });
    }

    // ---- the Samples view
    function pickedRow() {
      var all = rows();
      for (var i = 0; i < all.length; i++) if (all[i].n === selected) return all[i];
      return null;
    }
    function partName(p) { return t('convert.samples.part.' + p); }
    function samplesView() {
      var all = rows();
      var box = h(doc, 'div', { class: 'convert-samples' + (selected ? ' with-panel' : '') });
      var main = h(doc, 'div', { class: 'convert-samples-main' });
      var findBox = h(doc, 'input', {
        class: 'field convert-find', type: 'search', value: find, 'aria-label': t('convert.samples.find'), placeholder: t('convert.samples.find'),
        'data-help': 'lab.sample', on: { input: function () { find = findBox.value; drawList(); } }
      });
      main.appendChild(h(doc, 'div', { class: 'convert-samples-top' }, [h(doc, 'p', { class: 'convert-note', text: t('convert.samples.intro') }), findBox]));
      var head = h(doc, 'div', { class: 'convert-row convert-row-head', 'aria-hidden': 'true' }, [
        h(doc, 'span', { class: 'cr-play' }), h(doc, 'span', { class: 'cr-n' }), h(doc, 'span', { class: 'cr-name', text: t('convert.samples.col.sample') }),
        h(doc, 'span', { class: 'cr-wave' }), h(doc, 'span', { class: 'cr-arrow' }), h(doc, 'span', { class: 'cr-play' }),
        h(doc, 'span', { class: 'cr-sound', text: t('convert.samples.col.sound') }), h(doc, 'span', { class: 'cr-part', text: t('convert.samples.col.part') }),
        h(doc, 'span', { class: 'cr-from', text: t('convert.samples.col.from') }), h(doc, 'span', { class: 'cr-swap' })
      ]);
      var list = h(doc, 'div', { class: 'convert-rows', role: 'list', 'aria-label': t('convert.samples.list'), tabindex: '0' });
      function drawList() {
        ui.clear(list);
        var q = find.trim().toLowerCase();
        all.forEach(function (row) {
          if (q && (row.name + ' ' + row.soundName).toLowerCase().indexOf(q) === -1) return;
          var on = row.n === selected;
          var playing = audio && audio.n === row.n;
          var sampleLabel = t('convert.samples.play-sample', { name: row.name || String(row.n) });
          var play = h(doc, 'button', {
            class: 'convert-play' + (playing ? ' playing' : ''), type: 'button', 'aria-label': playing ? t('convert.samples.stop') : sampleLabel, 'data-help': 'lab.sample',
            'data-play': 'sample', on: { click: function () { if (playing) { stopSample(); draw(); } else playSample(row); } }
          }, [icon(playing ? 'stop' : 'play', 12)]);
          var n = h(doc, 'span', { class: 'cr-n', text: ui.tracker.hex(row.n, 2) });
          var wave = h(doc, 'span', { class: 'cr-wave' }); wave.appendChild(sampleWave(row, 100, 22));
          // The playhead over the sample heard (UIX-015).
          if (playing) { var line = h(doc, 'span', { class: 'cr-playhead', 'aria-hidden': 'true' }); wave.appendChild(line); audio.head = line; moveSampleHead(); }
          var swapBtn = h(doc, 'button', {
            class: 'button convert-swap', type: 'button', 'data-help': 'lab.use', 'aria-label': t('convert.samples.swap') + ' ' + (row.name || row.n),
            'aria-pressed': String(on), text: t('convert.samples.swap'), on: { click: function () { pick(row.n); } }
          });
          var sound = h(doc, 'button', {
            class: 'convert-play', type: 'button', 'aria-label': t('convert.samples.play-sound', { name: row.soundName }), 'data-help': 'lab.sample', 'data-play': 'sound',
            on: { click: function () { playSound(row); } }
          }, [icon('play', 12)]);
          list.appendChild(h(doc, 'div', { class: 'convert-row' + (on ? ' selected' : ''), role: 'listitem', 'data-sample': String(row.n) }, [
            play, n, h(doc, 'span', { class: 'cr-name', text: row.name || '' }), wave, h(doc, 'span', { class: 'cr-arrow', 'aria-hidden': 'true', text: '→' }),
            sound, h(doc, 'span', { class: 'cr-sound', text: row.soundName }), h(doc, 'span', { class: 'cr-part part-' + row.part, text: partName(row.part) }),
            h(doc, 'span', { class: 'cr-from', text: t('convert.samples.from.' + row.from) }), swapBtn
          ]));
        });
      }
      drawList();
      main.appendChild(head);
      main.appendChild(list);
      box.appendChild(main);
      var row = pickedRow();
      if (row) box.appendChild(swapPanel(row));
      return box;
    }
    function pick(n) { selected = selected === n ? 0 : n; picked = null; query = ''; swapTab = 'closest'; draw(); }

    function swapPanel(row) {
      var panel = h(doc, 'aside', { class: 'convert-side', role: 'document', 'aria-label': t('convert.samples.chosen', { n: ui.tracker.hex(row.n, 2), name: row.name || '' }) });
      panel.appendChild(h(doc, 'div', { class: 'convert-side-head' }, [
        h(doc, 'h3', { class: 'convert-section', text: t('convert.samples.chosen', { n: ui.tracker.hex(row.n, 2), name: row.name || '' }) }),
        h(doc, 'button', { class: 'convert-close', type: 'button', 'aria-label': t('convert.samples.close'), 'data-help': 'common.close', on: { click: function () { selected = 0; draw(); } } }, [icon('close', 14)])
      ]));
      var sampleBox = h(doc, 'div', { class: 'convert-wave-box' }); sampleBox.appendChild(sampleWave(row, 120, 32));
      var soundBox = h(doc, 'div', { class: 'convert-wave-box' }); soundBox.appendChild(soundWave(row, 120, 32));
      panel.appendChild(h(doc, 'div', { class: 'convert-waves' }, [
        h(doc, 'div', { class: 'convert-wave-cell', 'data-help': 'lab.sample' }, [h(doc, 'span', { class: 'convert-wave-label', text: t('convert.samples.amiga') }), sampleBox]),
        h(doc, 'div', { class: 'convert-wave-cell', 'data-help': 'lab.sample' }, [h(doc, 'span', { class: 'convert-wave-label', text: t('convert.samples.chip-sound', { name: row.soundName }) }), soundBox])
      ]));
      var kind = row.part === 'drums' ? t('convert.samples.kind.drum') : t('convert.samples.kind.pitched');
      panel.appendChild(h(doc, 'p', { class: 'convert-detected', 'data-help': 'lab.detected', text: row.part === 'drums' || typeof row.note !== 'number'
        ? t('convert.samples.detected.drum', { kind: kind, part: partName(row.part) })
        : t('convert.samples.detected', { kind: kind, note: ui.tracker.noteName(row.note), part: partName(row.part) }) }));
      panel.appendChild(h(doc, 'div', { class: 'convert-hear-row' }, [
        h(doc, 'button', { class: 'button', type: 'button', 'data-hear-sample': '1', 'data-help': 'lab.sample', on: { click: function () { playSample(row); } } },
          [icon('play', 12), h(doc, 'span', { text: t('convert.samples.hear-sample') })]),
        h(doc, 'button', { class: 'button', type: 'button', 'data-hear-sound': '1', 'data-help': 'lab.sample', on: { click: function () { playSound(row); } } },
          [icon('play', 12), h(doc, 'span', { text: t('convert.samples.hear-sound', { sound: row.soundName }) })])
      ]));
      panel.appendChild(h(doc, 'h3', { class: 'convert-section', text: t('convert.samples.swap-for') }));
      var drumsOnly = row.part === 'drums';
      var tabsEl = h(doc, 'div', { class: 'convert-swap-tabs', role: 'tablist', 'aria-label': t('convert.samples.swap-for') }, SWAP_TABS.map(function (name) {
        return h(doc, 'button', {
          class: 'convert-swap-tab' + (swapTab === name ? ' selected' : ''), type: 'button', role: 'tab', 'aria-selected': String(swapTab === name), 'data-swap-tab': name, 'data-help': name === 'closest' ? 'convert.samples.closest' : 'lab.closest',
          text: t('convert.samples.' + name), on: { click: function () { swapTab = name; picked = null; draw(); } }
        });
      }));
      panel.appendChild(tabsEl);
      var findSound = h(doc, 'input', {
        class: 'field convert-find', type: 'search', value: query, 'aria-label': t('convert.samples.find-sound'), placeholder: t('convert.samples.find-sound'),
        'data-help': 'lab.closest', on: { input: function () { query = findSound.value; drawCands(); } }
      });
      panel.appendChild(findSound);
      var candBox = h(doc, 'div', { class: 'convert-cands', role: 'list', tabindex: '0', 'aria-label': t('convert.samples.swap-for') });
      var useBtn = h(doc, 'button', { class: 'button primary convert-use', type: 'button', 'data-help': 'lab.use' });
      function drawCands() {
        ui.clear(candBox);
        var list = model.candidates(song(), row, swapTab, query, mine);
        if (!list.length) candBox.appendChild(h(doc, 'p', { class: 'convert-none', text: t(swapTab === 'mine' ? 'convert.samples.none-mine' : 'convert.samples.none') }));
        list.forEach(function (cand) {
          var on = picked === cand.key;
          candBox.appendChild(h(doc, 'div', { class: 'convert-cand' + (on ? ' selected' : '') + (cand.now ? ' now' : ''), role: 'listitem', 'data-cand': cand.key }, [
            h(doc, 'button', { class: 'convert-play', type: 'button', 'aria-label': t('convert.samples.hear-sound', { sound: cand.name }), 'data-help': 'lab.closest', on: { click: function () { playSound(row, cand); } } }, [icon('play', 12)]),
            h(doc, 'button', { class: 'convert-cand-pick', type: 'button', 'aria-pressed': String(on), 'data-help': 'lab.closest', on: { click: function () { picked = cand.key; drawCands(); } } }, [
              h(doc, 'span', { class: 'convert-cand-name', text: cand.name }),
              h(doc, 'span', { class: 'convert-cand-from', text: cand.drum ? partName('drums') : t('convert.samples.from.' + cand.from) })
            ]),
            cand.now ? h(doc, 'span', { class: 'convert-now', text: t('convert.samples.now') }) : null
          ]));
        });
        var chosen = list.filter(function (c) { return c.key === picked; })[0];
        useBtn.disabled = !chosen || chosen.now;
        useBtn.textContent = chosen ? t('convert.samples.use', { sound: chosen.name, sample: row.name || ui.tracker.hex(row.n, 2) }) : t('convert.samples.swap-for');
        useBtn.onclick = function () { if (chosen) useSound(row, chosen); };
      }
      drawCands();
      panel.appendChild(candBox);
      panel.appendChild(useBtn);
      panel.appendChild(h(doc, 'p', { class: 'convert-note', text: t(drumsOnly ? 'convert.samples.use.note.drum' : 'convert.samples.use.note', { part: partName(row.part).toLowerCase() }) }));
      if (!drumsOnly && !mineRead) readMine();
      return panel;
    }
    function useSound(row, cand) {
      var done = store.edit(function (s) { return model.swap(s, row, cand); }, null, { id: 'convert.samples.step' });
      if (done) store.set({ notice: t('convert.samples.done', { sample: row.name || ui.tracker.hex(row.n, 2), sound: cand.name }) });
      picked = null;
      draw();
    }
    function readMine() {
      mineRead = true;
      if (!o.mySounds) return;
      o.mySounds().then(function (list) { mine = Array.isArray(list) ? list : []; if (live && tab() === 'samples' && swapTab === 'mine' && selected) draw(); }, function () { mine = []; });
    }

    // ---- the frame
    var tabButtons = {};
    var tabBar = h(doc, 'div', { class: 'convert-tabs segments', role: 'tablist', 'aria-label': t('convert.tabs'), 'data-help': 'stage.convert' });
    var heading = h(doc, 'div', { class: 'convert-heading' });
    var importButton = h(doc, 'button', {
      class: 'button convert-import', type: 'button', 'data-help': 'file.open', on: { click: function () { if (o.bringIn) o.bringIn(); } }
    }, [icon('down', 14), h(doc, 'span', { text: t('file.open') })]);
    var body = h(doc, 'div', { class: 'convert-body' });
    var element = h(doc, 'div', { class: 'convert', 'data-convert': '' }, [
      h(doc, 'div', { class: 'convert-top' }, [heading, tabBar, h(doc, 'span', { class: 'grow' }), importButton]), body
    ]);
    var live = false;

    function draw() {
      var current = tab();
      element.setAttribute('data-tab', current);
      var from = model.fromLine(song().importReport);
      ui.clear(heading);
      heading.appendChild(h(doc, 'h2', { class: 'convert-title', text: t('convert.title') }));
      heading.appendChild(h(doc, 'p', { class: 'convert-from', text: from ? t('convert.from', from) : t('convert.from.none') }));
      ui.clear(tabBar);
      tabs().forEach(function (name) {
        var count = name === 'samples' ? rows().length : 0;
        var b = h(doc, 'button', {
          class: 'segment convert-tab' + (name === current ? ' selected' : ''), type: 'button', role: 'tab', 'aria-selected': String(name === current), 'data-tab': name,
          'data-help': 'convert.tab.' + name, on: { click: function () { setTab(name); } }
        }, [h(doc, 'span', { text: t('convert.tab.' + name) }), count ? h(doc, 'span', { class: 'convert-count', text: String(count) }) : null]);
        tabButtons[name] = b;
        tabBar.appendChild(b);
      });
      ui.clear(body);
      body.appendChild(current === 'report' ? reportView() : current === 'chip' ? chipView() : samplesView());
      stale = false;
    }

    return {
      element: element,
      update: function (state, changed) {
        live = true;
        if (stale || !changed || changed.indexOf('song') !== -1 || changed.indexOf('convertTab') !== -1 || changed.indexOf('stage') !== -1) {
          if (!state.playing && hearing) hearing = false;
          // A new song: the picked sample is gone.
          if (!changed || changed.indexOf('song') !== -1) { var r = pickedRow(); if (!r) selected = 0; }
          draw();
        } else if (hearing && !state.playing) hearing = false;
      },
      stale: function () { stale = true; live = false; stopSample(); }
    };
  }

  ui.createConvertStage = createConvertStage;
})();
