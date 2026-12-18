// SPDX-License-Identifier: GPL-3.0-or-later
// Test set-up proof: the browser tests play at a quarter of their volume
// (about -12 dB) out of the speakers, and nothing a test reads changes. A
// known tone is played: the level measured in the page, at the node the app
// and the tests listen at, is the tone's own level; the level reaching the
// speakers, at the gain put in just before them, is a quarter of it. The
// browsers have no common switch for their sound output, so every browser
// takes the same route: the page's own gain before the destination.
/* global AudioContext, OfflineAudioContext */
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

const AMPLITUDE = 0.5;
// RMS of a sine of that amplitude: A / sqrt(2) [C: 0.5 / 1.41421 = 0.35355].
const TONE_RMS = AMPLITUDE / Math.SQRT2;

async function measure(page) {
  await page.goto('index.html');
  await page.mouse.click(5, 5);
  return page.evaluate(async (amp) => {
    const ctx = new AudioContext();
    await ctx.resume();
    const osc = ctx.createOscillator();
    osc.frequency.value = 440;
    const source = ctx.createGain();
    source.gain.value = amp;
    osc.connect(source);
    const reading = ctx.createAnalyser();
    reading.fftSize = 2048;
    source.connect(reading);
    source.connect(ctx.destination);
    const speakers = window.__speakerTap ? window.__speakerTap(ctx) : null;
    // The tone starts a little ahead on the audio clock, and a window is read only once all of it
    // lies after that: a window holding the silence before the tone would read low. A busy machine
    // can be slow to start the audio thread, so the first reads 50 ms after start() may not be there yet.
    const from = ctx.currentTime + 0.05;
    const settled = from + reading.fftSize / ctx.sampleRate;
    osc.start(from);
    const rms = (node) => {
      const data = new Float32Array(node.fftSize);
      let sum = 0, n = 0;
      return () => { node.getFloatTimeDomainData(data); for (const v of data) { sum += v * v; n++; } return Math.sqrt(sum / n); };
    };
    const inPage = rms(reading), atSpeakers = speakers ? rms(speakers) : null;
    let a = 0, b = 0;
    while (ctx.currentTime < settled) await new Promise((r) => setTimeout(r, 10));
    // The audio clock is not the reading: a busy Firefox hands the analyser's samples to the page
    // later than its clock moves, so a window can still begin in the silence before the tone. The
    // reads start once each window begins with the tone: its first 64 samples (about half a period
    // of 440 Hz) are not all silent.
    const begun = (node) => {
      const data = new Float32Array(node.fftSize);
      node.getFloatTimeDomainData(data);
      for (let i = 0; i < 64; i++) if (data[i] !== 0) return true;
      return false;
    };
    while (!begun(reading) || (speakers && !begun(speakers))) await new Promise((r) => setTimeout(r, 10));
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 50));
      a = inPage();
      if (atSpeakers) b = atSpeakers();
    }
    // An offline render must not be scaled: it is a file, not the speakers.
    const off = new OfflineAudioContext(1, 4410, 44100);
    const o2 = off.createOscillator();
    const g2 = off.createGain();
    g2.gain.value = amp;
    o2.connect(g2);
    g2.connect(off.destination);
    o2.start();
    const rendered = await off.startRendering();
    let peak = 0;
    for (const v of rendered.getChannelData(0)) peak = Math.max(peak, Math.abs(v));
    return { inPage: a, atSpeakers: b, route: window.__speakerRoute || null, offlinePeak: peak };
  }, AMPLITUDE);
}

test('the speakers get a quarter of the level; the level measured in the page is the tone\'s own', async ({ page, browserName }, testInfo) => {
  const r = await measure(page);
  testInfo.annotations.push({ type: 'route', description: browserName + ': ' + r.route });
  expect(r.route, 'the test set-up put the gain in').toBe('page gain 0.25 before the destination');
  // The page's reading: unchanged, within 2% of the tone's own level.
  expect(Math.abs(r.inPage / TONE_RMS - 1)).toBeLessThan(0.02);
  // The speakers: a quarter, within 2% [C: 0.25 x 0.35355 = 0.08839; 20 x log10(0.25) = -12.04 dB].
  expect(Math.abs(r.atSpeakers / (TONE_RMS * 0.25) - 1)).toBeLessThan(0.02);
  // A file rendered offline is not touched: its peak is the tone's amplitude.
  expect(Math.abs(r.offlinePeak / AMPLITUDE - 1)).toBeLessThan(0.02);
});
