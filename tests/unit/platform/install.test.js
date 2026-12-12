// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-003, PLT-006, PLT-007, NFR-004, PLT-016. The web app side of the
// page: nothing from a folder; at a web address the manifest and the service
// worker; a waiting version offered, never forced; files the desktop opens.
// The files the worker keeps and the manifest are checked against the page.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync, existsSync } = require('node:fs');
const identity = require('../../helpers/identity.js');

load('src/identity.js');
const App = load('src/app.js');
load('src/platform/index.js');
const { platform } = load('src/platform/install.js');

function listeners() {
  const map = {};
  return {
    map,
    addEventListener(type, fn) { (map[type] = map[type] || []).push(fn); },
    fire(type) { (map[type] || []).forEach((fn) => fn()); },
  };
}

// A page, its service worker container and its registration.
function fakePage(opts) {
  const o = opts || {};
  const appended = [];
  const registration = Object.assign(listeners(), { waiting: o.waiting || null, installing: null, updates: 0, update() { this.updates++; return Promise.resolve(); } });
  const container = Object.assign(listeners(), {
    controller: o.controller ? {} : null,
    registered: [],
    register(url) { this.registered.push(url); return o.refuse ? Promise.reject(new Error('no')) : Promise.resolve(registration); },
  });
  const win = {
    location: { protocol: o.protocol || 'https:', reloaded: 0, reload() { this.reloaded++; } },
    navigator: o.noWorker ? {} : { serviceWorker: container },
    document: { createElement: () => ({}), head: { appendChild: (e) => appended.push(e) } },
    setInterval: (fn, ms) => { win.interval = ms; },
  };
  return { win, registration, container, appended };
}

describe('the page of a web app', () => {
  it('does nothing from a folder: no manifest, no worker', async () => {
    const p = fakePage({ protocol: 'file:' });
    const r = await platform.install.start({ window: p.win }, {});
    expect(r.registered).toBe(false);
    expect(p.container.registered).toEqual([]);
    expect(p.appended).toEqual([]);
  });

  it('does nothing where the browser has no service workers', async () => {
    const r = await platform.install.start({ window: fakePage({ noWorker: true }).win }, {});
    expect(r.registered).toBe(false);
  });

  it('at a web address adds the manifest and registers the worker', async () => {
    const p = fakePage();
    const r = await platform.install.start({ window: p.win }, {});
    expect(r.registered).toBe(true);
    expect(p.container.registered).toEqual(['sw.js']);
    expect(p.appended.length).toBe(1);
    expect(p.appended[0].rel).toBe('manifest');
    expect(p.appended[0].href).toBe('shells/web/manifest.webmanifest');
  });

  it('a worker the browser refuses is not an error', async () => {
    const r = await platform.install.start({ window: fakePage({ refuse: true }).win }, {});
    expect(r.registered).toBe(false);
  });

  it('asks for a new version again while the page stays open', async () => {
    const p = fakePage();
    await platform.install.start({ window: p.win }, {});
    expect(p.win.interval).toBe(60 * 60 * 1000);
  });

  it('the first visit installs without an update notice', async () => {
    const p = fakePage({ controller: false });
    let offered = 0;
    await platform.install.start({ window: p.win }, { updateReady() { offered++; } });
    const worker = Object.assign(listeners(), { state: 'installing' });
    p.registration.installing = worker;
    p.registration.fire('updatefound');
    worker.state = 'installed';
    worker.fire('statechange');
    expect(offered).toBe(0);
  });

  it('a new version installed behind a working one is offered, and not applied until the user says', async () => {
    const p = fakePage({ controller: true });
    let apply = null;
    await platform.install.start({ window: p.win }, { updateReady(a) { apply = a; } });
    const sent = [];
    const worker = Object.assign(listeners(), { state: 'installing', postMessage(m) { sent.push(m); } });
    p.registration.installing = worker;
    p.registration.fire('updatefound');
    worker.state = 'installed';
    worker.fire('statechange');
    expect(typeof apply).toBe('function');
    expect(sent).toEqual([]);
    // The worker taking over by itself (another tab) does not reload this page.
    p.container.fire('controllerchange');
    expect(p.win.location.reloaded).toBe(0);
    apply();
    await new Promise((r) => setTimeout(r, 0));
    expect(sent).toEqual([{ type: 'skip-waiting' }]);
    p.container.fire('controllerchange');
    expect(p.win.location.reloaded).toBe(1);
  });

  // The page's script loads after start-up: the browser may have found the new version, and be copying
  // it, before the script listens for that. It is offered when it has installed, as it would have been.
  it('a new version already installing when the page starts listening is offered once it has installed', async () => {
    const p = fakePage({ controller: true });
    const sent = [];
    const worker = Object.assign(listeners(), { state: 'installing', postMessage(m) { sent.push(m); } });
    p.registration.installing = worker;
    let offered = 0;
    let apply = null;
    await platform.install.start({ window: p.win }, { updateReady(a) { offered++; apply = a; } });
    expect(offered).toBe(0);
    worker.state = 'installed';
    worker.fire('statechange');
    expect(offered).toBe(1);
    apply();
    await new Promise((r) => setTimeout(r, 0));
    expect(sent).toEqual([{ type: 'skip-waiting' }]);
  });

  it('a version already waiting when the page opens is offered; the work is saved before the reload', async () => {
    const sent = [];
    const waiting = { postMessage(m) { sent.push(m); } };
    const p = fakePage({ controller: true, waiting });
    const order = [];
    let apply = null;
    await platform.install.start({ window: p.win }, {
      updateReady(a) { apply = a; },
      beforeReload() { order.push('saved'); return Promise.resolve(); },
    });
    apply();
    await new Promise((r) => setTimeout(r, 0));
    expect(order).toEqual(['saved']);
    expect(sent).toEqual([{ type: 'skip-waiting' }]);
  });
});

describe('files the desktop opens in the installed app (PLT-006)', () => {
  it('the first file of a launch is read and handed over with its handle', async () => {
    const p = fakePage({ protocol: 'file:' });
    let consumer = null;
    p.win.launchQueue = { setConsumer(fn) { consumer = fn; } };
    const opened = [];
    await platform.install.start({ window: p.win }, { opened: (f) => opened.push(f) });
    const handle = { getFile: () => Promise.resolve({ name: 'a.pt3', arrayBuffer: () => Promise.resolve(new Uint8Array([1, 2, 3]).buffer) }) };
    consumer({ files: [handle, {}] });
    await new Promise((r) => setTimeout(r, 0));
    expect(opened.length).toBe(1);
    expect(opened[0].name).toBe('a.pt3');
    expect(Array.from(opened[0].bytes)).toEqual([1, 2, 3]);
    expect(opened[0].handle).toBe(handle);
    // A launch with no files opens nothing.
    consumer({ files: [] });
    consumer({});
    await new Promise((r) => setTimeout(r, 0));
    expect(opened.length).toBe(1);
  });
});

describe('what the offline copy keeps (NFR-004)', () => {
  const page = readFileSync('index.html', 'utf8');
  const all = [...App.files.shell, ...App.files.start, ...Object.values(App.files.onDemand).flat()];

  it('every file in the lists exists', () => {
    expect(all.filter((f) => !existsSync(f))).toEqual([]);
  });

  it('holds every style sheet the page links', () => {
    const sheets = Array.from(page.matchAll(/<link\b[^>]*\bhref="([^"]+)"/g), (m) => m[1]);
    expect(sheets.length).toBeGreaterThan(0);
    expect(sheets.filter((s) => !App.files.shell.includes(s))).toEqual([]);
  });

  it('holds every font the style sheets name, and the page', () => {
    const fonts = Array.from(readFileSync('src/ui/fonts.css', 'utf8').matchAll(/url\('\.\.\/\.\.\/([^']+)'\)/g), (m) => m[1]);
    expect(fonts.length).toBeGreaterThan(0);
    expect(fonts.filter((f) => !App.files.shell.includes(f))).toEqual([]);
    expect(App.files.shell).toContain('index.html');
  });

  it('holds nothing twice in the shell, and the manifest', () => {
    expect(App.files.shell.filter((f, i) => App.files.shell.indexOf(f) !== i)).toEqual([]);
    expect(App.files.shell).toContain(platform.install.MANIFEST);
  });

  it('the page links no manifest of its own: the script adds it at a web address only', () => {
    expect(/rel="manifest"/.test(page)).toBe(false);
  });
});

describe('the service worker file', () => {
  const sw = readFileSync('sw.js', 'utf8');

  it('reads its file list from the app, keeps one cache for a version and holds the new version back', () => {
    expect(sw).toContain("importScripts('src/app.js')");
    expect(sw).toContain('App.files.onDemand');
    expect(sw).toContain("'app-' + self.App.version");
    // It never takes over by itself: only when the page sends the message.
    expect(sw.match(/skipWaiting\(\)/g).length).toBe(1);
    expect(sw).toContain("'skip-waiting'");
  });

  it('takes nothing from another site and never answers a write', () => {
    expect(sw).toContain('url.origin !== self.location.origin');
    expect(sw).toContain("request.method !== 'GET'");
  });
});

describe('the web-app manifest (PLT-003, PLT-006)', () => {
  const manifest = JSON.parse(readFileSync('shells/web/manifest.webmanifest', 'utf8'));

  it('names the app from the identity file and starts the page in its own scope', () => {
    expect(manifest.name).toBe(identity.name);
    expect(manifest.short_name).toBe(identity.shortName);
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('../../index.html');
    expect(manifest.scope).toBe('../../');
  });

  it('has icons that exist, in the two sizes a browser asks for', () => {
    const png = manifest.icons.filter((i) => i.type === 'image/png').map((i) => i.sizes).sort();
    expect(png).toEqual(['192x192', '512x512']);
    for (const i of manifest.icons) expect(existsSync('shells/web/' + i.src), i.src).toBe(true);
    for (const i of manifest.icons) expect(App.files.shell, i.src).toContain('shells/web/' + i.src);
  });

  it('asks to open the project file and PT3 files', () => {
    const handler = manifest.file_handlers[0];
    expect(handler.action).toBe('../../index.html');
    const exts = Object.values(handler.accept).flat();
    expect(exts).toContain(identity.fileExtension);
    expect(exts).toContain('.pt3');
  });
});
