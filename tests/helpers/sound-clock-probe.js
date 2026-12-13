// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool for the CI runners, not part of the app, run by hand or by a
// probe job: how well each test browser's sound clock keeps time on this
// machine, and which output it plays to. It launches folder-chromium and
// folder-firefox exactly as the browser tests do (playwright.config.js,
// with tests/helpers/sound-device.js) and, in each, plays a tone for 3 s of
// wall time while recording it. Reported per browser: how long until the
// clock moved, how far the clock moved, how long the recording holds, and
// the clients the stand-in sound server had while it played.
//   node tests/helpers/sound-clock-probe.js [together]
// "together" runs two of each browser at once, as two test workers do.
/* global AudioContext, MediaRecorder, Blob */
'use strict';
const { spawnSync } = require('node:child_process');
process.env.E2E_SET = process.env.E2E_SET || 'day';
const config = require('../../playwright.config.js');
const { chromium, firefox } = require('@playwright/test');

const SECONDS = 3;

function measure(secs) {
  return (async () => {
    const ctx = new AudioContext();
    const t0 = performance.now();
    await ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0.1;
    osc.connect(gain);
    gain.connect(ctx.destination);
    const dest = ctx.createMediaStreamDestination();
    gain.connect(dest);
    osc.start();
    while (ctx.currentTime === 0 && performance.now() - t0 < 5000) await new Promise((r) => setTimeout(r, 1));
    const startMs = performance.now() - t0;
    const chunks = [];
    const rec = new MediaRecorder(dest.stream);
    rec.ondataavailable = (e) => chunks.push(e.data);
    const c0 = ctx.currentTime;
    const w0 = performance.now();
    rec.start();
    await new Promise((r) => setTimeout(r, secs * 1000));
    const stopped = new Promise((r) => { rec.onstop = r; });
    rec.stop();
    const c1 = ctx.currentTime;
    const w1 = performance.now();
    await stopped;
    let recordingS;
    try {
      recordingS = (await ctx.decodeAudioData(await new Blob(chunks).arrayBuffer())).duration;
    } catch (e) {
      recordingS = 'not decoded: ' + e.message;
    }
    await ctx.close();
    return {
      sampleRate: ctx.sampleRate, baseLatency: ctx.baseLatency, outputLatency: ctx.outputLatency,
      startMs: Math.round(startMs), wallS: +((w1 - w0) / 1000).toFixed(3), clockS: +(c1 - c0).toFixed(3),
      recordingS: typeof recordingS === 'number' ? +recordingS.toFixed(3) : recordingS,
    };
  })();
}

function clients() {
  const server = process.env.STAND_IN_SOUND;
  if (!server) return 'no stand-in';
  const r = spawnSync('pactl', ['list', 'sink-inputs'], { env: { ...process.env, PULSE_SERVER: server }, encoding: 'utf8' });
  const names = (r.stdout || '').split('\n').filter((l) => /application\.(name|process\.binary) =/.test(l)).map((l) => l.trim());
  return names.length ? names : 'none';
}

function threads() {
  const r = spawnSync('ps', ['-eLo', 'pid,tid,cls,rtprio,comm'], { encoding: 'utf8' });
  return (r.stdout || '').split('\n').filter((l) => / (RR|FF) /.test(l)).map((l) => l.trim().replace(/\s+/g, ' '));
}

async function one(projectName, label) {
  const project = config.projects.find((p) => p.name === projectName);
  const type = (project.use.browserName || project.use.defaultBrowserType) === 'firefox' ? firefox : chromium;
  const browser = await type.launch({ ...project.use.launchOptions, headless: true });
  try {
    const page = await browser.newPage();
    await page.goto('about:blank');
    const running = page.evaluate(measure, SECONDS);
    await new Promise((r) => setTimeout(r, 1500));
    const heardBy = clients();
    const rt = threads();
    const got = await running;
    return { label, project: projectName, browser: browser.browserType().name(), version: browser.version(), PULSE_SERVER: (project.use.launchOptions.env || {}).PULSE_SERVER || '(none)', ...got, standInClients: heardBy, realTimeThreads: rt };
  } finally {
    await browser.close();
  }
}

(async () => {
  const together = process.argv[2] === 'together';
  const runs = together
    ? [['folder-firefox', 'ff-1'], ['folder-firefox', 'ff-2'], ['folder-chromium', 'cr-1'], ['folder-chromium', 'cr-2']]
    : [['folder-chromium', 'cr'], ['folder-firefox', 'ff']];
  const results = together
    ? await Promise.all(runs.map(([p, l]) => one(p, l)))
    : await runs.reduce((acc, [p, l]) => acc.then(async (list) => list.concat([await one(p, l)])), Promise.resolve([]));
  for (const r of results) console.log('PROBE ' + (together ? 'together ' : 'alone ') + JSON.stringify(r));
})().catch((e) => { console.error(e); process.exit(1); });
