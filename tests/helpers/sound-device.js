// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. Which sound device a test browser plays
// to on a machine with no speakers (the CI runners; tests/helpers/
// stand-in-sound.sh). STAND_IN_SOUND names the stand-in sound server.
// Firefox plays only through a sound server, so it is given that address.
// Chromium is given none: it finds no server and uses its own output, which
// keeps time on the runners (it did before the stand-in existed). Where
// STAND_IN_SOUND is not set (any machine with speakers) nothing changes.
'use strict';

// The launch options to add for a browser ('chromium' or 'firefox': the
// project's browserName, or its device's defaultBrowserType).
function soundLaunch(browserName, env = process.env) {
  const server = env.STAND_IN_SOUND;
  if (!server) return {};
  const out = { ...env };
  delete out.PULSE_SERVER;
  if (browserName === 'firefox') out.PULSE_SERVER = server;
  return { env: out };
}

module.exports = { soundLaunch };
