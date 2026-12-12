// SPDX-License-Identifier: GPL-3.0-or-later
// Shared by the browser specs that listen to the app's own output.
'use strict';

// Each read sees the analyser's longest history, 32,768 samples (about 680 ms
// at 48 kHz), and a last read is taken at the end, so no stretch goes unread
// however late the timer fires. With 2,048 samples (about 43 ms) a short
// snare fell between two reads when eight test browsers ran at once: 0 heard
// in 4 of 9 runs [M, release watch list, 5 December 2026].
const HISTORY = 32768;

// The loudest the app's own output gets over the next stretch of time.
async function loudest(page, ms) {
  return page.evaluate(async ([wait, HISTORY]) => {
    const player = window.App.ui.app.transport.player();
    if (!player || !player.context) return 0;
    const analyser = player.context.createAnalyser();
    analyser.fftSize = HISTORY;
    player.output.connect(analyser);
    const data = new Float32Array(analyser.fftSize);
    let peak = 0;
    const end = performance.now() + wait;
    while (performance.now() < end) {
      analyser.getFloatTimeDomainData(data);
      for (const v of data) peak = Math.max(peak, Math.abs(v));
      await new Promise((r) => setTimeout(r, 20));
    }
    analyser.getFloatTimeDomainData(data);
    for (const v of data) peak = Math.max(peak, Math.abs(v));
    player.output.disconnect(analyser);
    return peak;
  }, [ms, HISTORY]);
}

// The same, listening from before an action that makes a sound: started
// first and awaited after, so the start of a short sound is not missed.
// The player may only be made by the action; it is joined the moment it is,
// and the `ms` of listening run from then (a busy machine can take longer
// than `ms` to make it: up to 3 s is allowed for that).
function listenFrom(page, ms) {
  return page.evaluate(async ([wait, HISTORY]) => {
    const made = performance.now() + 3000;
    let player = null;
    while (performance.now() < made) {
      player = window.App.ui.app.transport.player();
      if (player && player.context) break;
      await new Promise((r) => setTimeout(r, 5));
    }
    if (!player || !player.context) return 0;
    const end = performance.now() + wait;
    const analyser = player.context.createAnalyser();
    analyser.fftSize = HISTORY;
    player.output.connect(analyser);
    const data = new Float32Array(analyser.fftSize);
    let peak = 0;
    while (performance.now() < end) {
      analyser.getFloatTimeDomainData(data);
      for (const v of data) peak = Math.max(peak, Math.abs(v));
      await new Promise((r) => setTimeout(r, 20));
    }
    analyser.getFloatTimeDomainData(data);
    for (const v of data) peak = Math.max(peak, Math.abs(v));
    player.output.disconnect(analyser);
    return peak;
  }, [ms, HISTORY]);
}

module.exports = { loudest, listenFrom };
