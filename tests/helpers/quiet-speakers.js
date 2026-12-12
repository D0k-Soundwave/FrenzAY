// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. Puts the browser tests' sound out of the
// speakers at a quarter of its level (D0k's PC is not to be shouted at by a
// test run). Test set-up only: a script run in every page the tests open
// puts a gain of 0.25 just before the real destination of every live audio
// context. Everything before it, which is where the app and the tests read
// the sound, is untouched, and an offline context (a file being rendered) is
// left alone. Every browser takes this route: Chromium has no switch for its
// sound output, and a page gain is the one thing that can be read back by a
// test (the proof test, tests/e2e/quiet-speakers.spec.js).
/* global AudioNode, AudioDestinationNode, OfflineAudioContext, window */
'use strict';

// 0.25 of the amplitude: 20 x log10(0.25) = -12.04 dB [C].
const SPEAKER_GAIN = 0.25;

// The text run in each page before its own scripts.
function pageScript(gain) {
  return '(' + function (level) {
    var realConnect = AudioNode.prototype.connect;
    var stages = new WeakMap();
    function stageFor(destination) {
      var ctx = destination.context;
      var stage = stages.get(ctx);
      if (!stage) {
        stage = ctx.createGain();
        stage.gain.value = level;
        realConnect.call(stage, destination);
        stages.set(ctx, stage);
      }
      return stage;
    }
    AudioNode.prototype.connect = function (target) {
      var rest = Array.prototype.slice.call(arguments, 1);
      if (target instanceof AudioDestinationNode && !(target.context instanceof OfflineAudioContext)) {
        realConnect.apply(this, [stageFor(target)].concat(rest));
        return target;
      }
      return realConnect.apply(this, arguments);
    };
    // For the proof test: a reading of what reaches the speakers.
    window.__speakerTap = function (ctx) {
      var tap = ctx.createAnalyser();
      tap.fftSize = 2048;
      realConnect.call(stageFor(ctx.destination), tap);
      return tap;
    };
    window.__speakerRoute = 'page gain ' + level + ' before the destination';
  }.toString() + ')(' + JSON.stringify(gain) + ');';
}

// Every context the runner makes gets the script. The runner's own library
// has no setting for a script in every page, so the browser objects' context
// maker is wrapped once, here, in each process that loads the config.
function install(playwrightCore) {
  const core = playwrightCore || require('playwright-core');
  const script = pageScript(SPEAKER_GAIN);
  for (const type of [core.chromium, core.firefox]) {
    if (!type || type.__quietSpeakers) continue;
    type.__quietSpeakers = true;
    const launch = type.launch;
    type.launch = async function () {
      const browser = await launch.apply(this, arguments);
      const proto = Object.getPrototypeOf(browser);
      if (!proto.__quietSpeakers) {
        proto.__quietSpeakers = true;
        const make = proto.newContext;
        proto.newContext = async function () {
          const context = await make.apply(this, arguments);
          await context.addInitScript(script);
          return context;
        };
      }
      return browser;
    };
  }
}

module.exports = { install, pageScript, SPEAKER_GAIN };
