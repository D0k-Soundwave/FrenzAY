// SPDX-License-Identifier: GPL-3.0-or-later
// What is playing here (EDT-025, Pro only): what the chip and each channel
// carry at a row, as lines of words with the row each was set on. Reads the
// state from core.stateAt (the sequencer's own, as Play from here starts
// with it); changes nothing.
//
//   App.ui.playingHereModel.read(song, at) -> null, or
//     { where: { position, pattern, row },
//       chip: { speed: line, buzz: line | null, noise: line | null },
//       channels: [{ channel, letter, name, cursor, lines: [line], extras: [line] }],
//       none: true when no lanes, moves or on/off switches are in force }
//   at: { position, row, channel } (channel: the cursor's chip channel)
//   line: { kind, label, value, sub, from: { position, row } | null }
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  function hex(n, w) { return ui.tracker.hex(n, w); }
  function t(id, vars) { return ui.t(id, vars); }

  // The cell naming a setting on a channel, at the place it was set.
  function cellAt(song, channel, p) {
    var pattern = song.patterns[song.positions[p.position]];
    return pattern && App.core.positionCells(pattern)[channel] ? App.core.positionCells(pattern)[channel][p.row] || null : null;
  }

  function line(kind, value, sub, from, extra) {
    var out = { kind: kind, label: t('playinghere.line.' + kind), value: value, sub: sub || '', from: from || null };
    if (extra) Object.keys(extra).forEach(function (k) { out[k] = extra[k]; });
    return out;
  }

  function noteText(note) {
    return ui.tracker.noteName ? ui.tracker.noteName(note) : String(note);
  }

  // The line of a table sound a channel plays next: its lanes move together
  // (core.instrumentForm), so the volume lane's position is the line.
  function tableLine(smp, ch) {
    var p = ch.lanePos[0];
    var t = App.core.instrumentForm.tableLines(smp);
    return p >= t.frames.length ? t.loop : p;
  }

  // Whether the line of the sound a channel is on has noise.
  function soundHasNoise(song, ch) {
    var smp = App.core.instrumentOf(song, ch.sample);
    if (!smp || !ch.sounding) return false;
    if (App.core.isLaneSound && App.core.isLaneSound(smp)) {
      try { return !!App.core.laneFrame(App.core.instrumentForm.soundLanes(smp), ch.lanePos).line.noise; } catch { return false; }
    }
    var i = tableLine(smp, ch);
    var lines = App.core.instrumentForm.tableLines(smp).frames;
    return !!(lines[i] && lines[i].noise);
  }

  function glideLine(song, rec, c, ch, o) {
    if (!(ch.slideCounter > 0 || ch.slideAmount !== 0)) return null;
    var from = App.core.placeOf(o.glide);
    var cell = cellAt(song, c, from);
    var fx = null;
    (cell && cell.effects || []).forEach(function (e) { if (e.type === 'slide' || e.type === 'portamento') fx = e; });
    var code = fx && ui.tracker.effectCode ? ui.tracker.effectCode(fx) : hex(Math.abs(ch.slideStep), 2);
    var sub;
    var step = hex(Math.abs(ch.slideStep), 2);
    if (ch.slideToTarget) sub = t('playinghere.glide.to', { note: noteText(ch.targetNote), step: step });
    else if (ch.slideDelay > 1) sub = t('playinghere.glide.every', { step: step, n: ch.slideDelay });
    else sub = t('playinghere.glide.per', { step: step });
    return line('glide', code, sub, from);
  }

  function channelLines(song, rec, c, here, cursor) {
    var where = App.core.songChips.channel(song, c);
    var chipIndex = where.chip;
    var ch = rec.state.chips[chipIndex].channels[where.channel];
    var o = rec.origins.channels[c];
    var P = App.core.placeOf;
    var lines = [];
    var started = ch.sounding && o.note === App.core.placeKey(here.position, here.row);
    if (cursor && ch.sounding) lines.push(line('note', noteText(ch.note), '', P(o.note)));
    var smp = App.core.instrumentOf(song, ch.sample);
    var lane = smp && App.core.isLaneSound && App.core.isLaneSound(smp);
    var soundName = smp ? (smp.name || t('unnamed-instrument', { nn: hex(App.core.instrumentPlace(song, ch.sample) + 1, 2) })) : '';
    var soundSub = !ch.sounding ? t('playinghere.silent') : lane ? '' : t('playinghere.sound.line', { n: hex(smp ? tableLine(smp, ch) : ch.lanePos[0], 2) });
    lines.push(line('sound', hex(App.core.instrumentPlace(song, ch.sample) + 1, 2) + ' ' + soundName, soundSub, P(o.sample)));
    if (ch.ornament !== 0) {
      lines.push(line('ornament', hex(ch.ornament, 1), t('playinghere.ornament.step', { n: hex(ch.ornamentPos, 2) }) + (started ? t('playinghere.ornament.new') : ''), P(o.ornament)));
    }
    var glide = glideLine(song, rec, c, ch, o);
    if (glide) lines.push(glide);
    if (ch.envelopeOn && ch.envelopeAsk) {
      lines.push(line('buzz', t('playinghere.buzz.shape', { shape: hex(ch.envelopeAsk.shape, 1) }), t('playinghere.buzz.period', { period: hex(ch.envelopeAsk.period, 4) }), P(o.buzz)));
    }
    if (soundHasNoise(song, ch)) {
      lines.push(line('noise', hex(rec.state.chips[chipIndex].baseNoise, 2), t('playinghere.noise.one'), P(rec.origins.chip.noise)));
    }
    var named = ch.volume !== 15 || o.volume !== App.core.placeKey(0, 0);
    if (named) {
      var was = o.volumeWas && o.volume === App.core.placeKey(here.position, here.row) && o.volumeWas.value !== ch.volume
        ? t('playinghere.volume.was', { value: hex(o.volumeWas.value, 1), row: hex(P(o.volumeWas.at).row, 2) }) : '';
      lines.push(line('volume', hex(ch.volume, 1), was, P(o.volume)));
    }
    // Lanes, moves and on/off switches in force.
    var extras = [];
    if (lane && ch.sounding) {
      var own = App.core.instrumentForm.soundLanes(smp);
      var used = App.core.LANES.filter(function (name) { return own[name]; });
      var pos = App.core.LANES.map(function (name, i) { return own[name] ? name + ' ' + hex(ch.lanePos[i], 2) : null; }).filter(Boolean);
      if (used.length) extras.push(line('lanes', pos.join(' · '), '', P(o.sample)));
    }
    if (ch.moveNote) extras.push(line('move', t('playinghere.move.note', { step: ch.moveNote.pos + 1, n: ch.moveNote.steps.length }), '', null));
    if (ch.moveBuzz) extras.push(line('move', t('playinghere.move.buzz', { step: ch.moveBuzz.pos + 1, n: ch.moveBuzz.steps.length }), '', null));
    if (ch.onOffCounter > 0 || ch.onTime > 0 || ch.offTime > 0) {
      if (ch.onOffCounter > 0) extras.push(line('onoff', t('playinghere.onoff.value', { on: ch.onTime, off: ch.offTime }), '', P(o.onOff)));
    }
    return { lines: lines, extras: extras };
  }

  // See the top of the file. Returns null where the song never reaches the row.
  function read(song, at) {
    if (!App.core.stateAt) return null;
    var rec = App.core.stateAt(song, at.position, at.row);
    if (!rec) return null;
    var P = App.core.placeOf;
    var pattern = song.positions[at.position];
    var chipState = rec.state.chips[0];
    var chip = {
      speed: line('speed', hex(rec.speed, 2), '', P(rec.origins.chip.speed)),
      buzz: null,
      noise: null
    };
    // The buzz period shows once any channel has the buzz on; the noise once it is set.
    var anyBuzz = false;
    rec.state.chips.forEach(function (c) { c.channels.forEach(function (ch) { if (ch.envelopeOn) anyBuzz = true; }); });
    if (anyBuzz) chip.buzz = line('buzz', hex(chipState.envelopePeriod, 4), '', P(rec.origins.chip.buzz));
    if (chipState.baseNoise !== 0) chip.noise = line('noise', hex(chipState.baseNoise, 2), '', P(rec.origins.chip.noise));
    var count = App.core.songChips.channelCount(song);
    var channels = [];
    var none = true;
    var pat = song.patterns[pattern];
    for (var c = 0; c < count; c++) {
      var cursor = c === at.channel;
      var made = channelLines(song, rec, c, at, cursor);
      if (made.extras.length) none = false;
      var most = ui.tracker.mostUsedSample && pat ? ui.tracker.mostUsedSample({ rows: pat.rows, channels: App.core.positionCells(pat) }, c, song) : null;
      var letter = ui.channelLetter(song, c);
      var sample = most === null || most === undefined ? null : App.core.instrumentOf(song, most);
      channels.push({
        channel: c, letter: letter, cursor: cursor, lines: made.lines, extras: made.extras,
        name: sample ? t('mixer.strip', { ch: letter, name: sample.name || t('unnamed-instrument', { nn: hex(App.core.instrumentPlace(song, most) + 1, 2) }) }) : letter
      });
    }
    return { where: { position: at.position, pattern: pattern, row: at.row }, chip: chip, channels: channels, none: none };
  }

  ui.playingHereModel = { read: read };
})();
