// SPDX-License-Identifier: GPL-3.0-or-later
// The browser tests' web server: each working copy of the repository gets
// its own port, worked out from its folder, so two copies tested at the same
// time never share a server and never test each other's files. A setting in
// the environment (TEST_PORT) overrides it. The server answers its folder's
// mark only for its own folder, so a server left running for another folder
// on the same port is never taken for this one's.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { spawn } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');
const { portFor, folderMark, FIRST, COUNT } = require('../../helpers/test-port.js');

const ROOT = path.resolve(__dirname, '..', '..', '..');

function get(port, url) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: url }, (res) => { res.resume(); resolve(res.statusCode); }).on('error', reject);
  });
}

describe('the port comes from the folder', () => {
  it('is the same every time for one folder, and inside its range', () => {
    const p = portFor('H:/work-b', {});
    expect(portFor('H:/work-b', {})).toBe(p);
    expect(p).toBeGreaterThan(FIRST - 1);
    expect(p).toBeLessThan(FIRST + COUNT);
  });

  it('differs between the two working copies', () => {
    expect(portFor('H:/work', {})).not.toBe(portFor('H:/work-b', {}));
    expect(folderMark('H:/work')).not.toBe(folderMark('H:/work-b'));
  });

  it('does not depend on the case of the letters or a last slash (Windows names one folder either way)', () => {
    expect(portFor('h:/WORK-B/', {})).toBe(portFor('H:/work-b', {}));
    expect(folderMark('h:/WORK-B/')).toBe(folderMark('H:/work-b'));
  });

  it('the environment setting overrides it; a setting that is not a port is refused', () => {
    expect(portFor('H:/work-b', { TEST_PORT: '4999' })).toBe(4999);
    expect(() => portFor('H:/work-b', { TEST_PORT: 'x' })).toThrow();
    expect(() => portFor('H:/work-b', { TEST_PORT: '80' })).toThrow();
    expect(() => portFor('H:/work-b', { TEST_PORT: '70000' })).toThrow();
  });
});

describe('the server answers its own folder only', () => {
  it('its own mark is found, another folder\'s is not', async () => {
    const port = 4100 + (process.pid % 90);
    const child = spawn(process.execPath, [path.join(ROOT, 'tests', 'helpers', 'static-server.js'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
    try {
      await new Promise((resolve, reject) => {
        child.stdout.once('data', resolve);
        child.once('exit', (code) => reject(new Error('server stopped: ' + code)));
      });
      expect(await get(port, '/__folder/' + folderMark(ROOT))).toBe(200);
      expect(await get(port, '/__folder/' + folderMark(ROOT + '-other'))).toBe(404);
      expect(await get(port, '/index.html')).toBe(200);
    } finally {
      child.kill();
    }
  });
});
