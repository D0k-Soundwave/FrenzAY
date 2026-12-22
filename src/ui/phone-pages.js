// SPDX-License-Identifier: GPL-3.0-or-later
// The phone's music page and its pages (UIX-021, UIX-034; boards phone-201 to phone-214, phone-266,
// phone-302, phone-305). Built on the phone held sideways only. It adds to the frame's own page:
//   - the top bar's tempo button, Fits in my game chip and Flip, and the line under the song's name;
//   - the eight edge buttons down the right, each opening a list page (big buttons) under a header with
//     "Back to the song" and the mini-player (Flip, play or stop, the time, the part);
//   - the quick bar over the notes, in place of the part chips, while something is chosen;
//   - a note's own page (More), and the page button beside the chosen part chip.
// The items of a list page open the sheets and stages the app already has until their own pages arrive.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  function createPhonePages(doc, store, o) {
    var h = ui.h, t = ui.t, m = ui.phonePagesModel, core = App.core;
    var root = o.root;
    var win = o.win || window;
    var page = null;                 // null: the music page; else { kind: 'list' | 'stage' | 'note' | 'fits' | 'tidy' | 'body', edge, stage, body, more }
    var bodyModules = {};            // the full pages built by phone-sound-pages.js and phone-chord-pages.js, by name
    var skipBody = false;            // a redraw for the clock only leaves the page body as it is
    var quick = { mode: 'actions' }; // the quick bar's own state: 'actions', 'length' or 'sound'
    var heard = [];                  // the versions heard, newest last: kept indexes and 'now'
    var fitsNow = { state: 'checking', kb: 0, share: 0, bytes: 0, work: 0, mem: 0, slowestT: 0, frameT: 70908 };
    
    function $(sel, within) { return (within || root).querySelector(sel); }
    function click(sel) { var el = $(sel); if (el && !el.disabled) { el.click(); return true; } return false; }
    function view() { return store.state.view === 'pro' ? 'pro' : 'simple'; }
    function whenFound(sel, run) {
      var tries = 0;
      (function look() {
        var el = $(sel);
        if (el) { run(el); return; }
        if (++tries < 40) win.setTimeout(look, 100);
      })();
    }

    // ---- the song's facts: where, how long, the part
    function times() { return core.songTimes(store.state.song); }
    function here(state) {
      var playing = state.playRow !== null && state.playPosition !== null;
      return { position: playing ? state.playPosition : state.position, row: playing ? state.playRow : state.row, playing: playing };
    }
    function secondsHere(state) {
      var w = times();
      var p = here(state);
      return w.blocks[p.position] ? core.timeOfRow(w, p.position, p.row || 0) : 0;
    }
    function timeText(sec) { return core.formatTime(sec, 1); }
    function partWord(part) { return t('part.' + (part || 'tune')); }
    function blockWord(state) {
      var p = here(state);
      var w = ui.simpleModel.where(state.song, p.position, p.row || 0);
      return w.name || t('simple.block-default', { n: w.number });
    }
    function patternIndex(state) { return state.song.positions[state.position]; }
    function pattern(state) { return state.song.patterns[patternIndex(state)]; }
    function stepSeconds(state) {
      var w = times();
      var b = w.blocks[state.position];
      var p = pattern(state);
      return b && p && p.rows ? b.length / p.rows : 0.12;
    }
    function barsOf(state) {
      var p = pattern(state);
      var beats = state.song.timeSignature ? state.song.timeSignature.beats : 4;
      var perBar = (state.song.rowsPerBeat || 4) * beats;
      return { per: perBar, count: Math.max(1, Math.ceil((p ? p.rows : perBar) / perBar)) };
    }

    // ---- the versions kept (UIX-034): inside the song, so they are saved with the project
    function versions() {
      return (store.snapshots ? store.snapshots() : []).map(function (s, i) { return { index: i, name: s.name, time: s.time }; });
    }
    var aside = null;                // the song as it stood when it was left for a version: "Now"
    var banner = null;               // after a switch: { text, back } (board phone-266)
    // What each version looked like when it was last kept or heard, so an edit after it makes the song "Now".
    var stamps = {};
    function stampNow() { return JSON.stringify(store.copyOfSong()); }
    function currentKey() {
      var key = heard.length ? heard[heard.length - 1] : 'now';
      if (key !== 'now' && stamps[key] !== undefined && stamps[key] !== stampNow()) { heard = m.heardAfter(heard, 'now'); key = 'now'; }
      return key;
    }
    function keepNow(name) {
      var n = versions().length + 1;
      if (store.saveSnapshot) store.saveSnapshot(name || t('phone.versions.kept', { n: n }));
      var list = versions();
      var kept = list[list.length - 1].index;
      stamps[kept] = stampNow();
      heard = m.heardAfter(heard, kept);
      banner = null;
      if (page && page.kind === 'body') { page = { kind: 'list', edge: 'versions' }; }
      drawAll();
    }
    function nameOfKey(key) {
      if (key === 'now') return t('phone.versions.now');
      var v = versions().filter(function (x) { return x.index === key; })[0];
      return v ? v.name : String(key);
    }
    function letterOf(key) {
      if (key === 'now') return t('phone.versions.now');
      var at = versions().map(function (x) { return x.index; }).indexOf(key);
      return at === -1 ? '' : String.fromCharCode(65 + at);
    }
    // Hear a version at the same place, still playing: the song as kept replaces the one on screen.
    function goTo(key) {
      var state = store.state;
      var at = secondsHere(state);
      var current = currentKey();
      if (key === current) return;
      if (current === 'now') aside = store.copyOfSong();
      if (key === 'now') { if (!aside) return; store.restoreCopy(aside); } else if (!store.restoreSnapshot(key)) return;
      heard = m.heardAfter(heard.length ? heard : [current], key);
      stamps[key] = stampNow();
      var words = t('phone.versions.switched', { version: letterOf(key) ? letterOf(key) + ', ' + nameOfKey(key) : nameOfKey(key), at: timeText(at) });
      banner = { text: words, back: current };
      store.set({ notice: words });
      drawAll();
    }
    function flip() {
      if (!heard.length) heard = ['now'];
      currentKey();
      var to = m.flipTarget(heard);
      if (to === null) {
        var list = versions();
        if (!list.length) return;
        to = list[list.length - 1].index;
      }
      goTo(to);
    }

    // ---- the top bar's additions (board phone-201)
    var tempoButton = h(doc, 'button', { class: 'top-button pp-tempo', type: 'button', 'data-help': 'simple.tempo', on: { click: function () { openPage('tempo', 'menu'); } } });
    var fitsDot = h(doc, 'span', { class: 'pp-fits-dot', 'aria-hidden': 'true' });
    var fitsLabel = h(doc, 'span', { class: 'pp-fits-label', text: t('phone.fits.label') });
    var fitsValue = h(doc, 'span', { class: 'pp-fits-value' });
    var fitsChip = h(doc, 'button', { class: 'top-button pp-fits', type: 'button', 'data-help': 'phone.fits', on: { click: function () { openFits(); } } },
      [fitsDot, h(doc, 'span', { class: 'pp-fits-words' }, [fitsLabel, fitsValue])]);
    var flipButton = h(doc, 'button', { class: 'top-button pp-flip', type: 'button', 'data-help': 'phone.flip', hidden: true, on: { click: flip } },
      [ui.icon(doc, 'swap', 16), h(doc, 'span', { text: t('phone.top.flip') })]);
    var whereLine = h(doc, 'span', { class: 'pp-where', 'data-help': 'simple.where' });
    var topbar = $('.topbar');
    topbar.appendChild(tempoButton);
    topbar.appendChild(fitsChip);
    topbar.appendChild(flipButton);
    topbar.appendChild(whereLine);

    function drawTop(state) {
      // live while the song plays (write-tools-model.js, tempoPlace)
      var bpmHere = ui.writeTools.tempoHere(state);
      tempoButton.textContent = t('phone.top.tempo', { bpm: bpmHere });
      tempoButton.setAttribute('aria-label', t('phone.top.tempo.label', { bpm: bpmHere }));
      var total = times().seconds || 0;
      whereLine.textContent = t('phone.top.where', { block: blockWord(state), at: timeText(secondsHere(state)), total: timeText(total) });
      var key = fitsNow.state;
      fitsChip.setAttribute('data-fits', key);
      fitsValue.textContent = key === 'checking' ? t('phone.fits.checking')
        : view() === 'pro' && key !== 'checking' ? t('phone.fits.pro', { n: fitsNow.share }) : t('phone.fits.' + key);
      var shows = m.flipShows(versions().length);
      flipButton.hidden = !shows;
      root.setAttribute('data-flip', shows ? 'true' : 'false');
      var to = m.flipTarget(heard);
      flipButton.setAttribute('aria-label', t('phone.top.flip.label', { version: to === null ? '' : nameOfKey(to) }).replace(/\s+$/, ''));
    }

    // How it fits, worked out a few seconds after the song stops changing (the figures the status bar's
    // Song size takes): 'game' (small and quick enough to sit in a game), 'alone' or 'big'.
    var fitsTimer = null;
    // The build that answers takes a moment of the page's time: it waits for a finger to lift (a long press is timed
    // by the page) and for the song to stop playing.
    var fingers = 0;
    doc.addEventListener('pointerdown', function (e) { if (e.pointerType === 'touch') fingers += 1; }, true);
    ['pointerup', 'pointercancel'].forEach(function (name) { doc.addEventListener(name, function (e) { if (e.pointerType === 'touch') fingers = Math.max(0, fingers - 1); }, true); });
    function measureFits() {
      var state = store.state;
      if (state.playing || fingers > 0) { fitsTimer = win.setTimeout(measureFits, fingers > 0 ? 400 : 1500); return; }
      var song = state.song;
      var any = song.patterns.some(function (p) {
        return App.core.positionCells(p).some(function (c) { return c.some(function (x) { return x && x.note !== undefined; }); }) ||
          Object.keys(p.parts || {}).some(function (k) { return (p.parts[k] || []).length > 0; }) || (p.chords || []).some(Boolean);
      });
      if (!any) { fitsNow = { state: 'game', kb: 0, share: 0, bytes: 0, work: 0, mem: 0, slowestT: 0, frameT: 70908 }; drawTop(state); return; }
      // The same paced build the Pro status bar asks for (formats.buildGamePaced): one run answers both.
      var stale = function () { return store.state.song !== song; };
      App.load('figures').then(function () {
        if (stale()) return null;
        return App.formats.buildGamePaced(song, { target: song.target.machine, address: 32768 }, { stop: function () { return stale() || store.state.playing; } });
      }).then(function (r) {
        if (stale()) return;
        // Dropped because the song began to play: asked again once it stops.
        if (r === null) { if (store.state.playing) scheduleFits(); return; }
        if (!r || !r.ok) return;
        var work = r.workSize || 0;
        var mem = (r.bytes || r.data.length) + work;
        var kb = mem / 1024;
        var share = Math.max(1, Math.round(r.slowest * 100));
        var limit = Number(store.state.gameKb) > 0 ? Number(store.state.gameKb) : 6;
        fitsNow = { state: kb > 64 ? 'big' : (kb <= limit && share <= 15 ? 'game' : 'alone'), kb: kb, share: share,
          bytes: r.bytes || r.data.length, work: work, mem: mem, slowestT: r.slowestT || 0, frameT: r.frameT || 70908 };
        drawTop(store.state);
        if (page && page.kind === 'fits') drawFits();
      }).catch(function () { /* the chip stays as it was */ });
    }
    function scheduleFits() {
      if (fitsTimer) win.clearTimeout(fitsTimer);
      fitsTimer = win.setTimeout(measureFits, 3000);
    }

    // ---- the page header with the mini-player (boards phone-266 and phone-302)
    var backButton = h(doc, 'button', { class: 'pp-back', type: 'button', 'data-help': 'phone.back', on: { click: function () { back(); } } },
      [ui.icon(doc, 'left', 16), h(doc, 'span', { text: t('phone.back') })]);
    var upButton = h(doc, 'button', { class: 'pp-up', type: 'button', hidden: true, 'data-help': 'phone.back', on: { click: function () { up(); } } },
      [ui.icon(doc, 'left', 14), h(doc, 'span', { class: 'pp-up-text' })]);
    var headTitle = h(doc, 'span', { class: 'pp-title' });
    var headSub = h(doc, 'span', { class: 'pp-sub' });
    var headFlip = h(doc, 'button', { class: 'pp-mini-flip', type: 'button', hidden: true, 'data-help': 'phone.flip', on: { click: flip } },
      [ui.icon(doc, 'swap', 16), h(doc, 'span', { text: t('phone.top.flip') })]);
    var headPlay = h(doc, 'button', { class: 'pp-mini-play', type: 'button', 'data-help': 'transport.play', on: { click: function () {
      var stop = $('.transport [data-help="transport.stop"]');
      var play = $('.transport [data-help="transport.play"]');
      if (store.state.playing && stop) stop.click(); else if (play) play.click();
    } } });
    var headTime = h(doc, 'span', { class: 'pp-time', 'data-help': 'simple.where' }, [h(doc, 'b', { class: 'pp-time-now' }), h(doc, 'span', { class: 'pp-time-of' })]);
    var headPart = h(doc, 'span', { class: 'pp-part' }, [h(doc, 'span', { class: 'pp-part-dot', 'aria-hidden': 'true' }), h(doc, 'span', { class: 'pp-part-name' })]);
    var header = h(doc, 'header', { class: 'pp-header', hidden: true }, [backButton, upButton, h(doc, 'span', { class: 'pp-heading' }, [headTitle, headSub]), headFlip, headPlay, headTime, headPart]);
    var PART_COLOUR = { tune: 'var(--part-tune, #4a9eff)', chords: 'var(--part-chords, #7fd4bd)', bass: 'var(--part-bass, #f5a742)', drums: 'var(--part-drums, #c58af9)' };

    function drawHeader(state) {
      headPlay.replaceChildren(ui.icon(doc, state.playing ? 'stop' : 'play', 16));
      headPlay.classList.toggle('playing', !!state.playing);
      headPlay.setAttribute('aria-label', t(state.playing ? 'phone.stop' : 'phone.play'));
      headTime.querySelector('.pp-time-now').textContent = timeText(secondsHere(state));
      headTime.querySelector('.pp-time-of').textContent = t('phone.time.of', { total: timeText(times().seconds || 0) });
      headPart.querySelector('.pp-part-name').textContent = partWord(state.part);
      headPart.querySelector('.pp-part-dot').style.background = PART_COLOUR[state.part] || PART_COLOUR.tune;
      headFlip.hidden = !m.flipShows(versions().length);
    }

    // ---- the edge buttons (board phone-204)
    var edgeNav = h(doc, 'nav', { class: 'edge-buttons', 'aria-label': t('phone.edges') });
    var edgeButtons = {};
    m.edges().forEach(function (id) {
      var b = h(doc, 'button', { class: 'edge-button', type: 'button', 'data-edge': id, 'data-help': 'phone.edge', on: { click: function () { openEdge(id); } } },
        [h(doc, 'span', { class: 'edge-icon', 'aria-hidden': 'true' }), h(doc, 'span', { class: 'edge-text' })]);
      edgeButtons[id] = b;
      edgeNav.appendChild(b);
    });
    var EDGE_ICON = { sounds: 'sound', chords: 'chords', beats: 'drum', movements: 'wave', song: 'arrange', versions: 'copy', share: 'export', settings: 'sliders' };
    function drawEdges(state) {
      var v = state.view === 'pro' ? 'pro' : 'simple';
      m.edges().forEach(function (id) {
        var b = edgeButtons[id];
        var word = m.edgeWord(id, v);
        b.querySelector('.edge-text').textContent = t('phone.edge.' + word);
        b.setAttribute('aria-label', t('phone.edge.' + word));
        var icon = b.querySelector('.edge-icon');
        if (icon.getAttribute('data-for') !== word) {
          icon.setAttribute('data-for', word);
          icon.replaceChildren(ui.icon(doc, word === 'export' ? 'export' : EDGE_ICON[id], 18));
        }
      });
    }

    // ---- list pages
    var listEl = h(doc, 'section', { class: 'pp-list', hidden: true });
    var textEl = h(doc, 'section', { class: 'pp-text', hidden: true });
    var bodyEl = h(doc, 'section', { class: 'pp-body', hidden: true });

    function itemSub(edge, item, state) {
      var key = 'phone.item.' + edge + '.' + item.id;
      var song = state.song;
      var pi = patternIndex(state);
      if (edge === 'sounds' && item.id === 'palette') return t(key + '.sub', { n: core.paletteOf ? core.paletteOf(song).length : 0 });
      if (edge === 'sounds' && item.id === 'choose') return t(key + '.sub', { part: partWord(state.part), sound: ui.soundPaletteModel && ui.soundPaletteModel.partSoundName ? ui.soundPaletteModel.partSoundName(song, state.part) : '' });
      if (edge === 'beats' && item.id === 'palette') return t(key + '.sub', { n: core.paletteBeats ? core.paletteBeats(song).length : 0 });
      if (edge === 'chords' && item.id === 'backing') {
        var chords = (song.patterns[pi] && song.patterns[pi].chords) || [];
        var names = chords.map(function (c) { return ui.chordModel.nameOf(c, song.key); }).filter(Boolean).slice(0, 4);
        return names.length ? t(key + '.sub', { chords: names.join(', ') }) : t(key + '.none');
      }
      if (edge === 'chords' && item.id === 'pick') return t(key + '.sub', { n: state.chordBar + 1 });
      if (edge === 'chords' && item.id === 'channel') { return t(key + '.sub', { channel: ui.backingModel.where(song, ui.channelModel.forBlock(song, pi).part('chords')) }); }
      if (edge === 'chords' && item.id === 'mood') { var k = ui.simpleModel.keyName(song.key); return t(key + '.sub', { mood: t(k.mode === 'minor' ? 'simple.key.sad' : 'simple.key.happy'), key: t('simple.key.' + k.mode, { note: k.note }) }); }
      if (edge === 'sounds' && item.id === 'more' && page && page.more) return t('phone.item.sounds.less.sub');
      if (edge === 'movements' && item.id === 'part') return ui.phoneMoves ? ui.phoneMoves.partLine(store) : t(key + '.sub', { part: partWord(state.part), moves: '' });
      if (edge === 'movements' && item.id === 'note') return ui.phoneMoves ? ui.phoneMoves.noteLine(store) : t(key + '.sub');
      if (edge === 'beats') {
        var bm = ui.beatModel;
        if (item.id === 'styles') return bm ? t(key + '.sub', { n: bm.count(), styles: bm.groups().length }) : '';
        if (item.id === 'block') {
          var pp = store.pattern ? store.pattern() : null;
          var found = bm && pp ? bm.identify((pp.parts && pp.parts.drums) || [], pp.rows) : null;
          return t(key + '.sub', { beat: found ? found.beat.name : t('partpage.beat.none') });
        }
        if (item.id === 'kit') { var kit = core.kitOf(song); return t(key + '.sub', { kit: kit ? kit.name : '' }); }
        if (item.id === 'options') return t(key + '.sub', { state: t(core.paletteOption(song, 'suit') ? 'phone.moves.on' : 'phone.moves.off').toLowerCase() });
      }
      if (edge === 'song' && item.id === 'fits') return t('phone.fits.' + (fitsNow.state === 'checking' ? 'checking' : fitsNow.state));
      if (edge === 'song' && item.id === 'madefor') return t(key + '.sub', { machine: ui.hasString('simple.machine.' + song.target.machine) ? t('simple.machine.' + song.target.machine) : t('machine.' + song.target.machine) });
      return t(key + '.sub');
    }
    function listSub(edge, state) {
      var word = m.edgeWord(edge, view());
      var song = state.song;
      var name = (state.song.title || state.song.name || '').toString() || ($('.song-title') ? $('.song-title').textContent : '');
      var total = timeText(times().seconds || 0);
      if (edge === 'song') return t('phone.list.song.sub', { name: name, n: song.positions.length, time: total });
      if (edge === 'share') return t('phone.list.' + word + '.sub', { name: name, time: total });
      return t('phone.list.' + edge + '.sub');
    }
    function drawList(state) {
      var edge = page.edge;
      var word = m.edgeWord(edge, view());
      headTitle.textContent = t('phone.edge.' + word);
      headSub.textContent = listSub(edge, state);
      ui.clear(listEl);
      if (edge === 'versions') { drawVersions(); return; }
      if (edge === 'beats' && !ui.beatModel) App.load('beatLibrary').then(function () { if (page && page.kind === 'list' && page.edge === 'beats') drawAll(); }, function () {});
      m.listItems(edge, view(), !!page.more).forEach(function (item) {
        var key = 'phone.item.' + (edge === 'share' ? 'share' : edge) + '.' + item.id;
        if (edge === 'sounds' && item.id === 'more' && page.more) key = 'phone.item.sounds.less';
        var badge = item.isNew ? t('phone.badge.new') : (item.pro && view() === 'pro' ? '' : '');
        listEl.appendChild(h(doc, 'button', { class: 'pp-item', type: 'button', 'data-item': item.id, 'data-help': 'phone.item', on: { click: function () { run(item, edge); } } }, [
          h(doc, 'span', { class: 'pp-item-icon', 'aria-hidden': 'true' }, [ui.icon(doc, item.icon, 18)]),
          h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: t(key) }), h(doc, 'span', { class: 'pp-item-sub', text: itemSub(edge, item, state) })]),
          badge ? h(doc, 'span', { class: 'pp-badge', text: badge }) : null,
          h(doc, 'span', { class: 'pp-item-go', 'aria-hidden': 'true' }, [ui.icon(doc, 'right', 14)])
        ]));
      });
    }
    function drawVersions() {
      var list = versions();
      var current = currentKey();
      if (banner) {
        listEl.appendChild(h(doc, 'div', { class: 'pp-banner', role: 'status' }, [
          ui.icon(doc, 'tick', 16), h(doc, 'span', { class: 'pp-banner-text', text: banner.text }),
          h(doc, 'button', { class: 'pp-banner-undo', type: 'button', on: { click: function () { var back = banner.back; goTo(back); } },
            text: t('phone.versions.undo', { version: letterOf(banner.back) || nameOfKey(banner.back) }) })
        ]));
      }
      if (!list.length) listEl.appendChild(h(doc, 'p', { class: 'pp-empty', text: t('phone.versions.empty') }));
      list.forEach(function (v, n) {
        listEl.appendChild(h(doc, 'div', { class: 'pp-version' + (current === v.index ? ' current' : ''), 'data-version': String(v.index) }, [
          h(doc, 'span', { class: 'pp-version-main' }, [
            h(doc, 'span', { class: 'pp-version-key', text: String.fromCharCode(65 + n) }),
            h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: v.name }), h(doc, 'span', { class: 'pp-item-sub', text: ageWords(v.time) })])
          ]),
          h(doc, 'button', { class: 'pp-version-hear', type: 'button', on: { click: function () { goTo(v.index); if (!store.state.playing) click('.transport [data-help="transport.play"]'); } } }, [ui.icon(doc, 'play', 14), h(doc, 'span', { text: t('phone.versions.hear') })]),
          h(doc, 'button', { class: 'pp-version-back', type: 'button', on: { click: function () { goTo(v.index); } }, text: t('phone.versions.back') })
        ]));
      });
      listEl.appendChild(h(doc, 'div', { class: 'pp-version now' + (current === 'now' ? ' current' : ''), 'data-version': 'now' }, [
        h(doc, 'span', { class: 'pp-version-main' }, [
          h(doc, 'span', { class: 'pp-version-key', text: t('phone.versions.now') }),
          h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: current === 'now' ? t('phone.versions.now.title', { name: list.length ? nameOfKey(list[list.length - 1].index) : '' }).replace(/^, /, '') : nameOfKey(current) }), h(doc, 'span', { class: 'pp-item-sub', text: t('phone.versions.now.sub') })])
        ]),
        aside && current !== 'now' ? h(doc, 'button', { class: 'pp-version-back', type: 'button', on: { click: function () { goTo('now'); } }, text: t('phone.versions.back') }) : null
      ]));
      listEl.appendChild(h(doc, 'button', { class: 'pp-keep', type: 'button', on: { click: function () { openPage('versions-keep', 'versions'); } } }, [ui.icon(doc, 'plus', 16), h(doc, 'span', { text: t('phone.versions.keep') })]));
      listEl.appendChild(h(doc, 'p', { class: 'pp-note pp-lock', text: t('phone.versions.note') }));
    }
    function ageWords(time) {
      var mins = Math.max(0, Math.round((Date.now() - (time || Date.now())) / 60000));
      return mins < 1 ? t('phone.versions.age.now') : mins === 1 ? t('phone.versions.age.one') : mins < 60 ? t('phone.versions.age.mins', { n: mins }) : mins < 120 ? t('phone.versions.age.hour') : mins < 1440 ? t('phone.versions.age.hours', { n: Math.floor(mins / 60) }) : t('phone.versions.age.days', { n: Math.floor(mins / 1440) });
    }

    // Fits in my game (boards phone-267 and phone-268): the answer in plain words and the figures behind it.
    // Simple: the answer, the room and the time it takes against the game size (a guide), and the three answers.
    // Pro: every figure. The game size is Settings' own; nothing here blocks anything.
    function num(n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
    function meter(fill, label) {
      return h(doc, 'div', { class: 'pp-meter', role: 'meter', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(Math.min(100, fill))) },
        [h(doc, 'span', { class: 'pp-meter-fill', style: 'width:' + Math.max(2, Math.min(100, fill)) + '%' }), h(doc, 'span', { class: 'pp-meter-mark', 'aria-hidden': 'true' })]);
    }
    function drawFits() {
      var state = store.state;
      var f = fitsNow;
      var limit = Number(state.gameKb) > 0 ? Number(state.gameKb) : 6;
      var machine = state.song.target.machine;
      var machineName = ui.hasString('simple.machine.' + machine) ? t('simple.machine.' + machine) : t('machine.' + machine);
      headTitle.textContent = t('phone.fits.label');
      headSub.textContent = t('phone.fits.page.sub', { machine: machineName });
      var pro = view() === 'pro';
      var checking = f.state === 'checking';
      var answer = checking ? t('phone.fits.checking') : t('phone.fits.' + f.state);
      var change = h(doc, 'button', { class: 'pp-big pp-fits-change', type: 'button', 'data-help': 'phone.fits', text: t('phone.fits.change'), on: { click: function () { openPage('set-background', 'settings'); } } });
      var head = h(doc, 'h2', { class: 'pp-answer', 'data-fits': f.state }, [h(doc, 'span', { class: 'pp-answer-dot', 'aria-hidden': 'true' }), h(doc, 'span', { text: answer }),
        pro ? h(doc, 'span', { class: 'pp-pro-badge', text: t('phone.badge.pro') }) : null]);
      var kids;
      if (checking) {
        kids = [h(doc, 'div', { class: 'pp-card-box' }, [head]), h(doc, 'div', { class: 'pp-card-box' }, [])];
      } else if (!pro) {
        var room = f.mem / (limit * 1024) * 100;
        var timeFill = f.share / 15 * 100;
        kids = [h(doc, 'div', { class: 'pp-card-box pp-fits-left' }, [
          head,
          h(doc, 'p', { class: 'pp-fits-lead', text: t('phone.fits.lead.' + f.state) }),
          h(doc, 'div', { class: 'pp-fits-line' }, [h(doc, 'b', { text: t('phone.fits.room') }), h(doc, 'span', { text: t('phone.fits.room.' + (f.mem < 2048 ? 'tiny' : f.mem <= limit * 1024 * 0.6 ? 'small' : f.mem <= limit * 1024 ? 'medium' : 'large'), { kb: (f.mem / 1024).toFixed(1) }) })]),
          meter(room, t('phone.fits.room')),
          h(doc, 'p', { class: 'pp-fits-small', text: t('phone.fits.guide', { kb: limit }) }),
          h(doc, 'div', { class: 'pp-fits-line' }, [h(doc, 'b', { text: t('phone.fits.time') }), h(doc, 'span', { text: t(f.share <= 7 ? 'phone.fits.time.light' : f.share <= 15 ? 'phone.fits.time.medium' : 'phone.fits.time.heavy', { n: f.share }) })]),
          meter(timeFill, t('phone.fits.time')),
          h(doc, 'p', { class: 'pp-fits-small', text: t('phone.fits.time.guide') }),
          h(doc, 'p', { class: 'pp-fits-banks' }, [ui.icon(doc, 'tick', 14), h(doc, 'span', { text: t('phone.fits.nobanks') })]),
          change
        ]), h(doc, 'div', { class: 'pp-card-box pp-fits-answers' }, [
          h(doc, 'h3', { class: 'pp-label', text: t('phone.fits.three') })
        ].concat(['game', 'alone', 'big'].map(function (k) {
          return h(doc, 'div', { class: 'pp-answer-card' + (f.state === k ? ' now' : ''), 'data-fits': k }, [
            h(doc, 'b', {}, [h(doc, 'span', { class: 'pp-answer-dot', 'aria-hidden': 'true' }), h(doc, 'span', { text: t('phone.fits.' + k) }), f.state === k ? h(doc, 'em', { text: t('phone.fits.yours') }) : null]),
            h(doc, 'span', { text: t('phone.fits.about.' + k) })
          ]);
        })))];
      } else {
        var rows = function (list) { return h(doc, 'dl', { class: 'pp-figures-list' }, list.map(function (r) { return h(doc, 'div', { class: r[2] ? 'strong' : '' }, [h(doc, 'dt', { text: r[0] }), h(doc, 'dd', { text: r[1] })]); })); };
        var tick = function (ok, label, value) { return h(doc, 'div', { class: 'pp-check' + (ok ? '' : ' bad'), 'data-ok': ok ? 'true' : 'false' }, [ui.icon(doc, ok ? 'tick' : 'close', 14), h(doc, 'span', { text: label }), h(doc, 'b', { text: value })]); };
        kids = [h(doc, 'div', { class: 'pp-card-box pp-fits-left' }, [
          h(doc, 'div', { class: 'pp-fits-headline' }, [head, h(doc, 'span', { class: 'pp-fits-tag', text: t('phone.fits.tag', { machine: machine === 'ZX128' ? '128K' : machineName }) })]),
          h(doc, 'h3', { class: 'pp-label', text: t('phone.fits.memory') }),
          rows([[t('phone.fits.m.file'), num(f.bytes)], [t('phone.fits.m.work'), num(f.work)], [t('phone.fits.m.in'), num(f.mem), true],
            [t('phone.fits.m.share'), (f.mem / 49152 * 100).toFixed(1) + '%'], [t('phone.fits.m.banks'), '0']]),
          meter(f.mem / (limit * 1024) * 100, t('phone.fits.memory')),
          h(doc, 'p', { class: 'pp-fits-small', text: t('phone.fits.marker', { n: num(limit * 1024) }) })
        ]), h(doc, 'div', { class: 'pp-card-box pp-fits-right' }, [
          h(doc, 'h3', { class: 'pp-label', text: t('phone.fits.frame', { t: num(f.frameT) }) }),
          rows([[t('phone.fits.t.slowest'), num(f.slowestT) + ' T - ' + f.share + '%'], [t('phone.fits.t.warn'), num(f.frameT * 0.15) + ' T']]),
          h(doc, 'h3', { class: 'pp-label', text: t('phone.fits.limits') }),
          tick(true, t('phone.fits.l.banks'), '0'), tick(f.share <= 15, t('phone.fits.l.frame'), f.share + '%'), tick(f.mem <= limit * 1024, t('phone.fits.l.memory', { n: num(limit * 1024) }), num(f.mem)),
          change
        ])];
      }
      textEl.replaceChildren(h(doc, 'div', { class: 'pp-fits-page' + (pro ? ' pro' : '') }, kids));
      return state;
    }
    function openFits() {
      page = { kind: 'fits', edge: 'song' };
      if (fitsNow.state === 'checking') measureFits();
      drawAll();
    }

    // ---- moving between the music page and the pages
    function goWrite() {
      var patch = { stage: 'write', start: false, songsScreen: false, sfxScreen: false };
      store.set(patch);
    }
    function close() { page = null; drawAll(); }
    function back() {
      if (!page && store.state.partPage && !store.state.start) { store.set(ui.partPageModel.leave(store.state)); return; }
      var kind = page && page.kind;
      if (kind === 'stage' && store.state.songsScreen === true) store.set({ songsScreen: false });
      page = null;
      goWrite();
      if (startBefore) { startBefore = false; store.set({ start: true }); }
      drawAll();
    }
    // The header's second button: from a note's tidy page back to its page, and from a stage to the list.
    function up() {
      if (!page) return;
      if (page.kind === 'tidy') { page = { kind: 'note' }; drawAll(); return; }
      if (page.kind === 'body') { var parent = parentOfBody(); if (!parent) { close(); return; } page = parent; var pm = parent.kind === 'body' ? bodyOf(parent.body) : null; if (pm && pm.enter) pm.enter(); drawAll(); return; }
      if (page.kind === 'stage' || page.kind === 'fits') { var edge = page.edge; if (store.state.songsScreen) store.set({ songsScreen: false }); goWrite(); page = { kind: 'list', edge: edge }; drawAll(); }
    }
    function openEdge(id) { banner = null; page = { kind: 'list', edge: id }; drawAll(); }
    // ---- the full pages (boards phone-227 to phone-230, phone-245 to phone-250)
    function bodyOf(name) {
      if (!bodyModules[name] && ui.phoneBodies && ui.phoneBodies[name]) bodyModules[name] = ui.phoneBodies[name](bodyCtx);
      return bodyModules[name] || null;
    }
    function openBody(name, edge) {
      var mod = bodyOf(name);
      if (!mod) return;
      var from = page && page.kind === 'body' && page.edge === (edge || page.edge) ? page.body : null;
      page = { kind: 'body', body: name, edge: edge || (page && page.edge) || 'sounds', from: from };
      if (mod.enter) mod.enter();
      drawAll();
    }
    function parentOfBody() {
      var mod = bodyOf(page.body);
      // Beat options and Set-ups opened from the Beats pages go back to the page they came from.
      if (mod && page.edge === 'beats' && page.from && mod.up !== 'beats-styles') return { kind: 'body', body: page.from, edge: 'beats' };
      if (mod && mod.up === 'palette' && page.edge === 'beats') return { kind: 'list', edge: 'beats' };
      if (mod && mod.up === 'music') return null;
      if (mod && mod.up === 'from') return page.from ? { kind: 'body', body: page.from, edge: page.edge } : (page.edge === 'menu' ? null : { kind: 'list', edge: page.edge });
      if (!mod || mod.up === 'edge' || !mod.up) return { kind: 'list', edge: page.edge };
      return { kind: 'body', body: mod.up, edge: page.edge };
    }
    function playFrom(row) {
      store.set({ row: row });
      if (!store.state.playing) click('.transport [data-help="transport.play"]');
    }
    var bodyCtx = {
      doc: doc, store: store,
      open: function (name) { openBody(name, edgeOf(name)); },
      stage: function (name) { openStage(name, page ? page.edge : 'song'); },
      view: view,
      toWrite: function (then) { toWrite(then); },
      partPage: function (part) { toWrite(function () { var patch = ui.partPageModel.open(store.state, part); if (patch) store.set(patch); }); },
      transport: o.transport || null,
      isOpen: function (name) { return !!page && page.kind === 'body' && page.body === name; },
      up: function () { up(); },
      redraw: function () { drawAll(); },
      playFrom: playFrom,
      commands: function () { return o.commands ? o.commands() : null; },
      togglePlay: function () { headPlay.click(); },
      keep: function (name) { keepNow(name); },
      keptCount: function () { return versions().length; },
      share: { choice: null },
      // The Menu pages (boards phone-215 to phone-224) and the pages they open.
      root: function () { return root; },
      openEdge: function (id) { openEdge(id); },
      page: function (name) { openPage(name, edgeOf(name)); },
      act: function (name) { if (ACTS[name]) ACTS[name](); },
      menus: function () { return menusNow; },
      loadMenus: function () { loadMenus(); }
    };
    // Which button's pages a page belongs to: the Menu's own, the Settings', the Share's or the Song's.
    var MENU_PAGES = ['find', 'tempo', 'loop-block', 'key-time', 'made-for', 'print-score', 'file-open', 'file-backup', 'undo-history', 'help-lessons', 'help-glossary', 'help-keys', 'note-names', 'pattern-rename', 'pattern-length'];
    function edgeOf(name) {
      if (/^set-/.test(name)) return 'settings';
      if (/^share-/.test(name)) return 'share';
      if (/^song-/.test(name)) return 'song';
      if (/^menu-/.test(name) || MENU_PAGES.indexOf(name) !== -1) return 'menu';
      return null;
    }
    var menusNow = null;
    function loadMenus() {
      var c = o.commands ? o.commands() : null;
      if (menusNow || !c || !c.menuBar) return;
      c.menuBar().then(function (menus) { menusNow = menus; drawAll(); }, function () { /* the pages stay as they are */ });
    }
    function upWord() {
      var parent = parentOfBody();
      if (!parent) return '';
      if (parent.kind === 'list') return t('phone.edge.' + m.edgeWord(parent.edge, view()));
      var mod = bodyOf(parent.body);
      return mod ? mod.title() : '';
    }
    var PRO_STAGE = { sounds: 'sound', song: 'arrange', share: 'export', export: 'export', convert: 'convert', chords: 'chords', polish: 'polish' };
    function openStage(stage, edge) {
      var name = view() === 'pro' ? (PRO_STAGE[stage] || stage) : (stage === 'export' ? 'share' : stage);
      page = { kind: 'stage', edge: edge, stage: name };
      store.set(ui.simpleModel.stagePress(store.state, name));
      drawAll();
    }
    function openMenu(id) { if (o.commands && o.commands() && o.commands().menuBar) o.commands().menuBar().then(function (menus) { menus.run(id); }); }
    function toWrite(then) { startBefore = false; page = null; goWrite(); drawAll(); if (then) win.setTimeout(then, 60); }
    var ACTS = {
      palette: function () { goWrite(); whenReady(function () { openBody('palette', 'sounds'); }); },
      mine: function () { openStage('sounds', page.edge); whenFound('.sound-family[data-family="mine"]', function (b) { b.click(); }); },
      draw: function () { if (view() === 'pro') { ACTS.make(); return; } openStage('sounds', page.edge); whenFound('.make-way[data-mode="draw"]', function (b) { b.click(); }); },
      more: function () { page.more = !page.more; drawAll(); },
      'chords-backing': function () { openChordsPage('chords-backing'); },
      'chords-select': function () { openChordsPage('chords-select'); },
      'chords-channel': function () { openChordsPage('chords-channel'); },
      'chords-mood': function () { openChordsPage('chords-mood'); },
      'chords-menu': function () {
        var tr = ui.writeParts && ui.writeParts.chords && ui.writeParts.chords.phone;
        if (tr && !tr.chosen().length) tr.choose([store.state.chordBar || 0]);
        openChordsPage('chords-menu');
      },
      'beats-palette': function () { openPage('beats-palette', 'beats'); },
      'beats-styles': function () { openPage('beats-styles', 'beats'); },
      'beats-pick': function () { openPage('beats-pick', 'beats'); },
      'beats-kit': function () { openPage('beats-kit', 'beats'); },
      'beats-options': function () { openPage('options', 'beats'); },
      'beats-setups': function () { openPage('setups', 'beats'); },
      'moves-part': function () { ui.phoneMoves.next = 'part'; openPage('moves-add', 'movements'); },
      'moves-note': function () { ui.phoneMoves.next = 'note'; openPage('moves-add', 'movements'); },
      'moves-more': function () { openPage('moves-more', 'movements'); },
      'song-blocks': function () { openPage('song-blocks', 'song'); },
      'song-songs': function () { openPage('song-songs', 'song'); },
      'song-check': function () { openPage('song-check', 'song'); },
      'song-parts': function () { openPage('song-parts', 'song'); },
      'share-spectrum': function () { openPage('share-spectrum', 'share'); },
      'share-wav': function () { openPage('share-wav', 'share'); },
      'share-link': function () { openPage('share-link', 'share'); },
      'share-open': function () { openPage('share-open', 'share'); },
      'share-steps': function () { openPage('share-steps', 'share'); },
      'share-formats': function () { openPage('share-formats', 'share'); },
      'share-save': function () { openPage('share-save', 'share'); },
      'share-earlier': function () { openPage('share-earlier', 'share'); },
      'share-export': function () { openPage('share-export', 'share'); },
      make: function () { openStage('sounds', page.edge); whenFound(view() === 'pro' ? 'section.studio .draw-open' : '.make-open', function (b) { b.click(); }); },
      effects: function () { page = { kind: 'stage', edge: 'sounds', stage: 'sounds' }; store.set({ stage: 'sounds', sfxScreen: true, start: false }); drawAll(); },
      fill: function () {
        var tr = ui.writeParts && ui.writeParts.chords && ui.writeParts.chords.phone;
        if (tr) { tr.fill(); drawAll(); return; }
        // The Write page is built first; then Fill for me runs from the chord track.
        goWrite();
        whenReady(function () { ui.writeParts.chords.phone.fill(); drawAll(); });
      },
      drums: function () { toWrite(function () { store.set({ part: 'drums', note: null, selection: [] }); }); },
      'part-page': function () { toWrite(function () { var patch = ui.partPageModel.open(store.state, store.state.part); if (patch) store.set(patch); }); },
      fits: function () { openFits(); },
      'save-as': function () { toWrite(function () { openMenu('file.save-as'); }); },
      earlier: function () { toWrite(function () { openMenu('file.earlier'); }); },
      tidy: function () {
        // Notes chosen: their own Tidy page (board phone-214); else the menu's own answer (nothing is chosen).
        if (chosenNotes(store.state).length) { page = { kind: 'tidy' }; drawAll(); return; }
        toWrite(function () { openMenu('edit.tidy'); });
      },
      'pitch-up': function () { act('pitch', 'simple-roll', 1); },
      'pitch-down': function () { act('pitch', 'simple-roll', -1); }
    };
    // The chord track is made with the Write page; a page that needs it waits for it.
    function whenReady(run) {
      var tries = 0;
      (function look() {
        if (ui.writeParts && ui.writeParts.chords) { run(); return; }
        if (++tries < 40) win.setTimeout(look, 100);
      })();
    }
    function openChordsPage(name) { goWrite(); whenReady(function () { openBody(name, 'chords'); }); }
    // The groups a page's models come in are loaded the first time it is opened.
    var NEEDS = { 'share-spectrum': ['share'], 'share-wav': ['share'], 'share-link': ['share'], 'share-open': ['share'], 'share-steps': ['share'], 'share-formats': ['share'], 'share-save': ['share'], 'share-earlier': ['share'], 'share-export': ['share'], 'song-blocks': ['song'], 'song-songs': ['songs'], 'song-parts': ['beatLibrary'], 'beats-palette': ['beatLibrary'], 'beats-styles': ['beatLibrary'], 'beats-style': ['beatLibrary'], 'beats-pick': ['beatLibrary'] };
    function openPage(name, edge) {
      goWrite();
      var groups = (NEEDS[name] || []).map(function (g) { return App.load(g); });
      Promise.all(groups).then(function () { whenReady(function () { openBody(name, edge); }); }, function () { /* the page stays as it was */ });
    }
    function run(item, edge) {
      var to = view() === 'pro' && item.toPro ? item.toPro : item.to;
      if (to.page) { openPage(to.page, edge); return; }
      if (to.stage) { openStage(to.stage, edge); return; }
      if (ACTS[to.act]) ACTS[to.act]();
    }

    // ---- the quick bar (boards phone-205 to phone-212)
    var qTitle = h(doc, 'span', { class: 'qb-title' });
    var qSub = h(doc, 'span', { class: 'qb-sub' });
    var qWho = h(doc, 'span', { class: 'qb-who' }, [qTitle, qSub]);
    var qActions = h(doc, 'span', { class: 'qb-actions' });
    var qClose = h(doc, 'button', { class: 'qb-close', type: 'button', 'aria-label': t('phone.quick.close'), title: t('phone.quick.close'), 'data-help': 'phone.quick',
      on: { click: function () { quick.mode = 'actions'; store.set({ note: null, selection: [] }); clearHits(); drawAll(); } } }, [ui.icon(doc, 'close', 16)]);
    var quickBar = h(doc, 'div', { class: 'quick-bar', role: 'group', 'aria-label': t('phone.quick.label'), hidden: true }, [qWho, qActions, qClose]);
    var QICON = { sound: 'sound', length: 'line', delete: 'trash', copy: 'copy', more: 'more', move: 'up', louder: 'up', 'change-chord': 'chords', longer: 'plus', effect: 'wave' };

    function chosenHits() {
      var out = [];
      root.querySelectorAll('.drum-box.ia-chosen').forEach(function (b) { out.push({ drum: b.getAttribute('data-drum'), step: Number(b.getAttribute('data-step')) }); });
      return out;
    }
    function clearHits() { var v = ui.interact && ui.interact.view ? ui.interact.view('drum-grid') : null; if (v && v.clear) v.clear(); }
    function chosenNotes(state) {
      var p = pattern(state);
      var parts = (p && p.parts) || {};
      return ui.writeTools.chosen(state).map(function (c) { var x = (parts[c.part] || [])[c.index]; return x ? { part: c.part, index: c.index, x: x } : null; }).filter(Boolean);
    }
    function currentKind(state) {
      if (state.layoutClass !== 'phone' || state.stage !== 'write' || page) return null;
      if (view() === 'pro') return null;
      return m.quickKind({ view: view(), part: state.part, notes: chosenNotes(state).length, hits: state.part === 'drums' ? chosenHits().length : 0, cell: false, room: false });
    }
    function qButton(id, run, text) {
      return h(doc, 'button', { class: 'qb-button', type: 'button', 'data-quick': id, 'data-help': 'phone.quick', on: { click: run } },
        [ui.icon(doc, QICON[id] || 'more', 16), h(doc, 'span', { text: text || t('phone.quick.' + id) })]);
    }
    function act(rule, name, by) {
      var vw = ui.interact && ui.interact.view ? ui.interact.view(name) : null;
      if (rule === 'pitch' && vw && vw.pitch) { vw.pitch(by, 'step'); return; }
      ui.interact.command(rule, name);
    }
    function nameFor(kind) { return kind === 'drum' ? 'drum-grid' : 'simple-roll'; }
    function lengthBy(by) { click(by > 0 ? '.strip-longer' : '.strip-shorter'); }

    function drawQuick(state) {
      var kind = currentKind(state);
      root.setAttribute('data-quick', kind ? 'true' : 'false');
      quickBar.hidden = !kind;
      if (!kind) { quick.mode = 'actions'; return; }
      quickBar.setAttribute('data-kind', kind);
      var notes = chosenNotes(state);
      var hits = kind === 'drum' ? chosenHits() : [];
      var first = notes[0];
      var w = times();
      var at = function (row) { var b = w.blocks[state.position]; return b ? core.timeOfRow(w, state.position, row) : 0; };
      var step = stepSeconds(state);
      if (kind === 'note' || kind === 'chord') {
        var nm = ui.rollModel.noteName(first.x.note, state.song.key);
        qTitle.textContent = kind === 'chord' ? nm : nm;
        qSub.textContent = t('phone.quick.note.sub', { at: timeText(at(first.x.row)), len: (Math.round(first.x.length * step * 10) / 10).toFixed(1) });
        if (kind === 'chord') qSub.textContent = t('phone.quick.chord.sub', { n: Math.floor(first.x.row / barsOf(state).per) + 1, at: timeText(at(first.x.row)) });
      } else if (kind === 'several') {
        var rows = notes.map(function (n) { return n.x.row; });
        var ends = notes.map(function (n) { return n.x.row + n.x.length; });
        qTitle.textContent = t('phone.quick.title.notes', { n: notes.length });
        qSub.textContent = t('phone.quick.span', { from: timeText(at(Math.min.apply(null, rows))), to: timeText(at(Math.max.apply(null, ends))) });
      } else if (kind === 'drum') {
        var hit = hits[0];
        qTitle.textContent = hits.length > 1 ? t('phone.quick.title.notes', { n: hits.length }) : drumName(hit.drum);
        qSub.textContent = t('phone.quick.hit.sub', { n: hit.step + 1, at: timeText(at(hit.step)) });
      }
      var key = kind + '|' + quick.mode + '|' + (notes[0] ? notes[0].x.length : '') + '|' + (state.song.palette ? 1 : 0);
      var length = notes[0] ? notes[0].x.length : 1;
      ui.clear(qActions);
      if (quick.mode === 'length') {
        var words = m.lengthWords(length, step);
        qActions.appendChild(h(doc, 'span', { class: 'qb-length', role: 'group' }, [
          h(doc, 'button', { class: 'qb-button qb-shorter', type: 'button', 'data-quick': 'shorter', on: { click: function () { lengthBy(-1); } } }, [ui.icon(doc, 'minus', 16), h(doc, 'span', { text: t('phone.quick.shorter') })]),
          h(doc, 'span', { class: 'qb-length-value' }, [h(doc, 'b', { text: words.seconds }), h(doc, 'span', { text: t(length === 1 ? 'phone.quick.length.step' : 'phone.quick.length.steps', { n: length }) })]),
          h(doc, 'button', { class: 'qb-button qb-longer', type: 'button', 'data-quick': 'longer', on: { click: function () { lengthBy(1); } } }, [ui.icon(doc, 'plus', 16), h(doc, 'span', { text: t('phone.quick.longer') })])
        ]));
        qActions.appendChild(h(doc, 'button', { class: 'qb-button qb-done', type: 'button', 'data-quick': 'done', on: { click: function () { quick.mode = 'actions'; drawAll(); } }, text: t('phone.quick.done') }));
        return key;
      }
      if (quick.mode === 'sound') {
        var palette = core.paletteOf ? core.paletteOf(state.song) : [];
        var picks = ui.writeTools.chosen(state);
        if (kind === 'drum') picks = chosenHits().map(function (x) { return { part: 'drums', drum: x.drum, step: x.step }; });
        palette.forEach(function (e) {
          qActions.appendChild(h(doc, 'button', { class: 'qb-sound', type: 'button', 'data-sound': e.id, 'data-help': 'spal.help.sound', on: { click: function () {
            var r = ui.soundPaletteModel.give(store, patternIndex(store.state), picks, e.id);
            if (r && r.notice) store.set({ notice: r.notice });
          } } }, [h(doc, 'span', { class: 'qb-sound-dot', 'aria-hidden': 'true', style: 'background: ' + (ui.soundPalette ? ui.soundPalette.colourOf(e) : 'var(--accent)') }), h(doc, 'span', { text: e.name })]));
        });
        qActions.appendChild(h(doc, 'button', { class: 'qb-sound qb-palette', type: 'button', on: { click: function () { quick.mode = 'actions'; drawAll(); ACTS.palette(); } }, text: t('phone.quick.palette') }));
        qWho.querySelector('.qb-sub').textContent = t('phone.quick.sound.for', { what: qTitle.textContent });
        qTitle.textContent = t('phone.quick.sound');
        return key;
      }
      m.quickActions(kind).forEach(function (id) {
        var run = {
          sound: function () { quick.mode = 'sound'; drawAll(); },
          length: function () { quick.mode = 'length'; drawAll(); },
          delete: function () { act('remove', nameFor(kind)); },
          copy: function () { act('copy', nameFor(kind)); },
          move: function () { act('pitch', 'simple-roll', 1); },
          louder: function () { act('pitch', 'drum-grid', 1); },
          'change-chord': function () { openChordsPage('chords-select'); },
          longer: function () { lengthBy(1); },
          more: function () { openNotePage(kind); }
        }[id];
        qActions.appendChild(qButton(id, run));
      });
      return key;
    }
    function drumName(id) { var el = root.querySelector('.drum-row[data-drum="' + id + '"] .drum-name'); var name = el ? el.textContent : id; return name.charAt(0).toUpperCase() + name.slice(1); }

    // ---- a note's own page (boards phone-213 and phone-214): everything a note can do, as big buttons
    var NOTE_ITEMS = [
      ['play-sel', 'sound', function () { click('.tool-play .play-selection, .tool-play button'); }],
      ['play-here', 'sound', function () { var b = root.querySelectorAll('.tool-play button')[1]; if (b) b.click(); }],
      ['up', 'up', function () { act('pitch', 'simple-roll', 1); }],
      ['down', 'down', function () { act('pitch', 'simple-roll', -1); }],
      ['start', 'clock', function () { /* shown, changed by dragging */ }],
      ['length', 'line', function () { quick.mode = 'length'; close(); }],
      ['sound', 'sound', function () { quick.mode = 'sound'; close(); }],
      ['movement', 'wave', function () { ACTS['moves-note'](); }],
      ['tidy', 'grid', function () { page = { kind: 'tidy' }; drawAll(); }],
      ['make', 'wave', function () { ACTS.make(); }],
      ['loop', 'swap', function () { close(); }],
      ['channel', 'chords', function () { close(); }],
      ['copy', 'copy', function () { act('copy', 'simple-roll'); close(); }],
      ['cut', 'copy', function () { act('cut', 'simple-roll'); close(); }],
      ['paste', 'paste', function () { act('paste', 'simple-roll'); close(); }],
      ['duplicate', 'copy', function () { act('duplicate', 'simple-roll'); close(); }],
      ['delete', 'trash', function () { act('remove', 'simple-roll'); close(); }],
      ['what', 'help', function () { close(); }]
    ];
    function openNotePage() { page = { kind: 'note' }; drawAll(); }
    function drawNotePage(state) {
      var notes = chosenNotes(state);
      var first = notes[0];
      var step = stepSeconds(state);
      var w = times();
      headTitle.textContent = t('phone.note.title');
      if (first) {
        headSub.textContent = t('phone.note.sub', {
          note: ui.rollModel.noteName(first.x.note, state.song.key), sound: ui.soundPaletteModel.partSoundName(state.song, first.part), at: timeText(core.timeOfRow(w, state.position, first.x.row)),
          len: (Math.round(first.x.length * step * 10) / 10).toFixed(1), part: partWord(first.part), channel: ''
        }).replace(/,\s*$/, '');
      } else headSub.textContent = '';
      ui.clear(listEl);
      NOTE_ITEMS.forEach(function (it) {
        var id = it[0];
        listEl.appendChild(h(doc, 'button', { class: 'pp-item pp-note-item', type: 'button', 'data-item': id, 'data-help': 'phone.item', on: { click: it[2] } }, [
          h(doc, 'span', { class: 'pp-item-icon', 'aria-hidden': 'true' }, [ui.icon(doc, it[1], 18)]),
          h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: t('phone.note.' + id) }), ui.hasString('phone.note.' + id + '.sub') ? h(doc, 'span', { class: 'pp-item-sub', text: noteSub(id, first, state) }) : null]),
          h(doc, 'span', { class: 'pp-item-go', 'aria-hidden': 'true' }, [ui.icon(doc, 'right', 14)])
        ]));
      });
    }
    function noteSub(id, first, state) {
      var key = 'phone.note.' + id + '.sub';
      if (!first) return t(key, { at: '', n: '', len: '', steps: '', sound: '', channel: '' });
      var step = stepSeconds(state);
      var w = times();
      return t(key, {
        at: timeText(core.timeOfRow(w, state.position, first.x.row)), n: Math.floor(first.x.row / barsOf(state).per) + 1,
        len: (Math.round(first.x.length * step * 10) / 10).toFixed(1), steps: t(first.x.length === 1 ? 'phone.quick.length.step' : 'phone.quick.length.steps', { n: first.x.length }),
        sound: ui.soundPaletteModel.partSoundName(state.song, first.part), channel: ''
      });
    }
    function drawTidy(state) {
      headTitle.textContent = t('phone.note.tidy');
      headSub.textContent = t('phone.note.tidy.sub');
      ui.clear(listEl);
      listEl.appendChild(h(doc, 'button', { class: 'pp-item', type: 'button', on: { click: function () { click('.tool-tidy .button, .tool-tidy button'); } } }, [h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: t('phone.note.tidy') })])]));
      return state;
    }

    // ---- the page button beside the chosen part chip (board phone-201)
    var pageButton = h(doc, 'button', { class: 'pp-page-button', type: 'button', 'data-help': 'chips.pick', 'aria-label': t('phone.part.page'), title: t('phone.part.page'),
      on: { click: function () { var patch = ui.partPageModel.open(store.state, store.state.part); if (patch) store.set(patch); } } }, [ui.icon(doc, 'grid', 16)]);
    var barChip = h(doc, 'span', { class: 'pp-bar-chip', role: 'status', 'data-help': 'chips.pick' }, [h(doc, 'b', { class: 'pp-bar-main' }), h(doc, 'span', { class: 'pp-bar-from' })]);
    // The Drums page's two cards beside the chips (board phone-202): the beat now playing and the kit.
    function card(cls, label, run, help) {
      return h(doc, 'button', { class: 'pp-card ' + cls, type: 'button', 'data-help': help, on: { click: run } }, [h(doc, 'span', { class: 'pp-card-label', text: label }), h(doc, 'span', { class: 'pp-card-value' })]);
    }
    var beatCard = card('pp-beat-card', t('phone.card.beat'), function () { ACTS['beats-pick'](); }, 'partpage.beat');
    var kitCard = card('pp-kit-card', t('phone.card.kit'), function () { ACTS['beats-kit'](); }, 'simple.change-kit');
    function beatLabel(state) {
      var s = state.song;
      var p = pattern(state);
      var beats = App.presets && App.presets.beats;
      var id = beats && ui.drumModel ? ui.drumModel.beatOf(s, patternIndex(state), beats) : null;
      var b = id ? ui.drumModel.findBeat(beats, id) : null;
      if (b) return b.name;
      if (ui.beatModel && p) {
        var found = ui.beatModel.identify((p.parts && p.parts.drums) || [], p.rows);
        if (found) return found.version === 'written' ? found.beat.name : t('beats.label.version', { beat: found.beat.name, version: t('beats.version.' + found.version) });
      }
      return t('partpage.beat.none');
    }
    function drawBar(state) {
      var bar = $('.write-bar');
      if (!bar) return;
      if (quickBar.parentNode !== bar) bar.appendChild(quickBar);
      watchChips(bar);
      var chips = bar.querySelector('.part-chips:not(.cell-chips)');
      if (chips) {
        var chosen = chips.querySelector('.part-chip[data-part="' + state.part + '"]');
        var holder = chosen ? (chosen.closest('.part-chip-group') || chosen) : null;
        if (holder && pageButton.previousSibling !== holder) holder.parentNode.insertBefore(pageButton, holder.nextSibling);
        if (barChip.parentNode !== chips.parentNode) chips.parentNode.insertBefore(barChip, chips.nextSibling);
      }
      if (beatCard.parentNode !== bar) { bar.appendChild(beatCard); bar.appendChild(kitCard); }
      if (state.part === 'drums') {
        beatCard.querySelector('.pp-card-value').textContent = beatLabel(state);
        var kn = bar.parentNode && bar.parentNode.querySelector('.drum-kitname');
        kitCard.querySelector('.pp-card-value').textContent = kn ? kn.textContent : '';
      }
      var bars = barsOf(state);
      var viewBar = Math.max(0, Math.min(bars.count - 1, state.chordBar || 0));
      barChip.querySelector('.pp-bar-main').textContent = t('phone.bar.of', { n: viewBar + 1, total: bars.count });
      barChip.querySelector('.pp-bar-from').textContent = t('phone.bar.from', { at: timeText(core.timeOfRow(times(), state.position, viewBar * bars.per)) });
      bar.setAttribute('data-part-shown', state.part);
    }

    // A part chip chooses the part; the page button beside it opens the part's own page (board phone-201).
    var chipsWatched = null;
    function watchChips(bar) {
      if (chipsWatched === bar) return;
      chipsWatched = bar;
      bar.addEventListener('click', function (e) {
        var chip = e.target.closest ? e.target.closest('.part-chip:not(.cell-chip)') : null;
        if (!chip || store.state.layoutClass !== 'phone' || store.state.partPage) return;
        e.stopPropagation();
        var part = chip.getAttribute('data-part');
        var shown = {};
        Object.keys(store.state.hiddenParts || {}).forEach(function (k) { if (k !== part) shown[k] = store.state.hiddenParts[k]; });
        var patch = { part: part, hiddenParts: shown };
        if (store.state.part !== part) { patch.note = null; patch.selection = []; }
        store.set(patch);
      }, true);
    }

    function drawPartHeader(state) {
      var song = state.song;
      var pi = patternIndex(state);
      var where = ui.backingModel.where(song, ui.channelModel.forBlock(song, pi).part(state.part));
      var w = times().blocks[state.position];
      drawHeader(state);
      backButton.querySelector('span').textContent = t('partpage.back');
      upButton.hidden = true;
      headTitle.textContent = partWord(state.part);
      headSub.textContent = t('phone.part.where', { where: where, time: timeText(w ? w.length : 0) });
    }

    // ---- put it all on the page
    function drawAll() {
      var state = store.state;
      if (state.layoutClass !== 'phone') return;
      drawTop(state);
      drawEdges(state);
      drawBar(state);
      // A page left open for a stage the user has left by some other road closes.
      if (page && (page.kind === 'stage') && state.stage !== page.stage) page = null;
      if (page && (page.kind === 'note' || page.kind === 'tidy') && !chosenNotes(state).length) page = null;
      if (state.stage !== 'write' && !page) { /* a stage opened some other way keeps its own page, without the header */ }
      // A part's own page (boards phone-259 to phone-262) has the same header: Back to the whole song, the part,
      // Flip and the mini-player.
      var partPage = !page && !!state.partPage && state.stage === 'write';
      var kind = page ? page.kind : (partPage ? 'partpage' : '');
      root.setAttribute('data-pp', kind);
      root.setAttribute('data-pp-edge', page && page.edge ? page.edge : '');
      if (kind !== 'body') root.removeAttribute('data-pp-body');
      // The Start page has the same header (board phone-286): Back to the song, its name, Flip and the mini-player.
      var startPage = !page && !partPage && state.start === true && state.view === 'simple';
      header.hidden = !page && !partPage && !startPage;
      if (partPage) drawPartHeader(state);
      upButton.hidden = !(page && (page.kind === 'tidy' || (page.kind === 'body' && !!parentOfBody()) || ((page.kind === 'stage' || page.kind === 'fits') && page.edge)));
      backButton.hidden = false;
      listEl.hidden = !(page && (page.kind === 'list' || page.kind === 'note' || page.kind === 'tidy'));
      textEl.hidden = !(page && page.kind === 'fits');
      bodyEl.hidden = !(page && page.kind === 'body');
      if (startPage) {
        backButton.querySelector('span').textContent = t('phone.back');
        headTitle.textContent = t('phone.start.title');
        headSub.textContent = t('phone.start.sub');
        drawHeader(state);
      }
      if (page) {
        backButton.querySelector('span').textContent = t('phone.back');
        drawHeader(state);
        if (page.kind === 'list') drawList(state);
        else if (page.kind === 'note') drawNotePage(state);
        else if (page.kind === 'tidy') drawTidy(state);
        else if (page.kind === 'fits') drawFits();
        else if (page.kind === 'body') drawBody();
        else if (page.kind === 'stage') {
          var edge = page.edge;
          headTitle.textContent = t('phone.edge.' + m.edgeWord(edge, view()));
          headSub.textContent = listSub(edge, state);
        }
        var up = upButton.querySelector('.pp-up-text');
        up.textContent = page.kind === 'tidy' ? t('phone.note.back') : page.kind === 'body' ? upWord() : (page.edge ? t('phone.edge.' + m.edgeWord(page.edge, view())) : '');
      }
      [listEl, textEl, bodyEl].forEach(fade);
      drawQuick(state);
      // A page opened from a button gives the focus back to it when the page closes (the header holding it has gone).
      var open = !!page || partPage;
      if (open && !wasOpen) opener = doc.activeElement && doc.activeElement !== doc.body && root.contains(doc.activeElement) ? doc.activeElement : null;
      if (!open && wasOpen && opener && opener.isConnected && (!doc.activeElement || doc.activeElement === doc.body || header.contains(doc.activeElement) || [listEl, textEl, bodyEl].some(function (el) { return el.contains(doc.activeElement); }))) { try { opener.focus({ preventScroll: true }); } catch { /* the button is gone */ } }
      if (!open) opener = null;
      wasOpen = open;
    }
    var opener = null, wasOpen = false;

    // The edge fade shows while a page has more below the screen (UIX-021).
    function fade(el) { el.setAttribute('data-more', el.scrollHeight - el.scrollTop - el.clientHeight > 2 ? 'true' : 'false'); }
    [listEl, textEl, bodyEl].forEach(function (el) { el.addEventListener('scroll', function () { fade(el); }); });
    function drawBody() {
      var mod = bodyOf(page.body);
      if (!mod) return;
      headTitle.textContent = mod.title();
      headSub.textContent = mod.sub();
      root.setAttribute('data-pp-body', page.body);
      if (skipBody) return;
      var keep = bodyEl.scrollTop;
      ui.clear(bodyEl);
      mod.draw(bodyEl);
      bodyEl.scrollTop = keep;
    }

    // The Menu button opens the hub page (board phone-215); a second press goes back to the song. It takes the press before
    // the menu bar's own panel (a list for the larger sizes).
    var startBefore = false;
    var menuButton = $('.menu-button');
    if (menuButton) {
      menuButton.addEventListener('click', function (e) {
        if (store.state.layoutClass !== 'phone') return;
        e.stopImmediatePropagation();
        e.preventDefault();
        if (page && page.kind === 'body' && page.body === 'menu-hub') { back(); return; }
        // From the Start screen the hub opens over it, and Back to the song goes back to Start.
        startBefore = store.state.start === true;
        goWrite();
        page = null;
        openBody('menu-hub', 'menu');
      }, true);
    }

    // ---- where the pieces go in the page
    var stages = $('.stages');
    if (stages) stages.appendChild(edgeNav);
    root.appendChild(header);
    root.appendChild(listEl);
    root.appendChild(textEl);
    root.appendChild(bodyEl);

    // Escape on a full page goes up one level (a dialog or a menu has had it first).
    doc.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || e.defaultPrevented || !page || page.kind !== 'body') return;
      if (doc.querySelector('.dialog-backdrop, .popover')) return;
      e.preventDefault();
      up();
    });

    // A drum hit chosen on the grid asks for the quick bar: the grid keeps its choice in the page, so watch for it.
    var watch = null;
    function watchHits() {
      var grid = $('.drum-rows');
      if (!grid || watch || !win.MutationObserver) return;
      watch = new win.MutationObserver(function () { drawQuick(store.state); });
      watch.observe(grid, { attributes: true, attributeFilter: ['class'], subtree: true });
    }

    store.subscribe(function (state, changed) {
      if (state.layoutClass !== 'phone') return;
      var wanted = ['chordHalf', 'chooseAdds', 'song', 'position', 'row', 'part', 'note', 'selection', 'stage', 'view', 'playing', 'playRow', 'playPosition', 'chordBar', 'layoutClass', 'start', 'songsScreen', 'sfxScreen', 'noteLength', 'partPage', 'gameKb'];
      if (changed && !changed.some(function (c) { return wanted.indexOf(c) !== -1; })) return;
      if (changed && changed.indexOf('song') !== -1) scheduleFits();
      if (changed && changed.indexOf('gameKb') !== -1) measureFits();
      watchHits();
      // The clock moving alone leaves the open page as it is, so a press on it is not lost.
      skipBody = !!changed && changed.every(function (c) { return ['playRow', 'playPosition', 'row', 'playing', 'position'].indexOf(c) !== -1; });
      drawAll();
      skipBody = false;
    });
    watchHits();
    drawAll();
    scheduleFits();

    ui.phoneNav = { open: function (name) { var edge = name.indexOf('chords') === 0 ? 'chords' : name.indexOf('beats') === 0 ? 'beats' : 'sounds'; openPage(name, edge); } };
    return {
      open: openEdge, close: close, update: drawAll, flip: flip,
      state: function () { return page ? { kind: page.kind, edge: page.edge || null, body: page.body || null } : null; }
    };
  }

  ui.createPhonePages = createPhonePages;
})();
