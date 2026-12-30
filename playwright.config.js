// SPDX-License-Identifier: GPL-3.0-or-later
// Browser tests (development only). Every project runs twice (docs/11, "Folder
// rule"): once with index.html opened straight from the folder (file://), the
// app's native way of running, and once with the same folder served at a web
// address. The web address comes from a small static file server that exists
// only for these tests; the app itself never needs a server.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { defineConfig, devices } = require('@playwright/test');
const { portFor, folderMark } = require('./tests/helpers/test-port.js');
const { keepProject, narrow } = require('./tests/helpers/e2e-sets.js');
const { soundLaunch } = require('./tests/helpers/sound-device.js');

// The browser tests play at a quarter of their volume (test set-up only).
require('./tests/helpers/quiet-speakers.js').install();
// Every test but the first-start one starts as a user who has answered
// "How do you like to work?" (test set-up only).
require('./tests/helpers/start-choice-answered.js').install();

// Each working copy has its own port, from its folder (TEST_PORT overrides
// it), so two copies tested at once never share a server. The server is
// asked for this folder's mark: one left running for another folder answers
// 404, is not reused, and the run stops on the port in use.
const PORT = portFor(__dirname);
const ORIGINS = {
  folder: pathToFileURL(__dirname).href + '/',
  web: `http://127.0.0.1:${PORT}/`,
};

// Brave is tested only where it is installed.
const bravePath = [
  path.join('C:', 'Program Files', 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
  path.join('C:', 'Program Files (x86)', 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/usr/bin/brave-browser',
].find((p) => p && fs.existsSync(p));

// Edge is tested only where it is installed.
const edgeInstalled = [
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  path.join('C:', 'Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  path.join('C:', 'Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/opt/microsoft/msedge/msedge',
].some((p) => p && fs.existsSync(p));

const responsive = /(responsive|tablet|phone|notation-touch|first-tune|menu-reach|transport-row|print|import-paced)\.spec\.js/;
const base = [
  // Desktop (docs/14-responsive-ui.md reference sizes)
  { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  // Headless Firefox draws about 34 pictures a second unless told the
  // display's rate [M, 4 Dec 2026: 136 animation frames in 4 s, against 241
  // in Chromium]; a 60 Hz display is what the measured tests assume.
  { name: 'firefox', use: { ...devices['Desktop Firefox'], launchOptions: { firefoxUserPrefs: { 'layout.frame_rate': 60 } }, viewport: { width: 1440, height: 900 } } },
  { name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
  // The installed Chrome and Edge. There is no WebKit project: Apple devices
  // are not test targets (PLT-002).
  { name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 900 } } },
  ...(bravePath ? [{ name: 'brave', use: { ...devices['Desktop Chrome'], launchOptions: { executablePath: bravePath }, viewport: { width: 1440, height: 900 } } }] : []),
  ...(edgeInstalled ? [{ name: 'edge', use: { ...devices['Desktop Edge'], channel: 'msedge', viewport: { width: 1440, height: 900 } } }] : []),
  // Tablet and phone: Android Chrome, held sideways only, at the reference
  // sizes in docs/14-responsive-ui.md (UIX-021: upright shows the turn
  // screen, which turn-screen.spec.js turns the window to reach). Apple
  // devices are not test targets (PLT-002).
  { name: 'tablet-landscape', testMatch: responsive, use: { ...devices['Galaxy Tab S4 landscape'], viewport: { width: 1024, height: 768 } } },
  // The size the tablet review pictures are taken at.
  { name: 'tablet-wide-landscape', testMatch: responsive, use: { ...devices['Galaxy Tab S4 landscape'], viewport: { width: 1180, height: 820 } } },
  // Phones are not supported (UIX-001; D0k, 29 December 2026): a phone sees only the needs-a-tablet screen, so the
  // phone project runs that screen's test only.
  { name: 'phone-landscape', testMatch: /turn-screen-responsive\.spec\.js/, use: { ...devices['Pixel 7 landscape'], viewport: { width: 844, height: 390 } } },
];

const projects = [];
for (const [origin, baseURL] of Object.entries(ORIGINS)) {
  for (const p of base) {
    const name = `${origin}-${p.name}`;
    // On a machine with no speakers, only Firefox is given the stand-in sound
    // server (tests/helpers/sound-device.js).
    const launchOptions = { ...p.use.launchOptions, ...soundLaunch(p.use.browserName || p.use.defaultBrowserType) };
    // E2E_SET names a set of projects (tests/helpers/e2e-sets.js); unset = all.
    // The release set also narrows what some projects run (e2e-sets.js, narrow).
    if (keepProject(name, process.env.E2E_SET)) projects.push({ ...p, ...narrow(name, process.env.E2E_SET, responsive), name, use: { ...p.use, baseURL, launchOptions } });
  }
}

module.exports = defineConfig({
  testDir: 'tests/e2e',
  // Dots, then a count of the tests waiting for an unbuilt roadmap item.
  reporter: [['dot'], [path.join(__dirname, 'tests', 'helpers', 'waiting-reporter.js')]],
  webServer: {
    command: `node ${JSON.stringify(path.join('tests', 'helpers', 'static-server.js'))} ${PORT}`,
    url: `${ORIGINS.web}__folder/${folderMark(__dirname)}`,
    reuseExistingServer: true,
  },
  projects,
});
