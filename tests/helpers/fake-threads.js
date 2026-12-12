// SPDX-License-Identifier: GPL-3.0-or-later
// Render threads for the plain-Node runner: a stand-in for the browser's
// Worker, Blob and URL that runs a thread's text alone in its own context
// (no App, nothing from the page), as a browser runs it. Messages are cloned
// both ways (structuredClone, with the buffers handed over) and arrive later,
// never at once, as between real threads.
//
//   fakeWindow({ refuse: ['blob'] | ['blob', 'data'], fail: 'blob' | 'data',
//                cpus, worker: false })
//     -> { window, started: [{ how, terminated }], texts }
//   refuse: the routes whose constructor throws (as a browser that will not
//           start a thread from that kind of address)
//   fail:   the route whose thread reports an error before it is ready
//   worker: false for a browser with no Worker at all
'use strict';

const vm = require('node:vm');

function later(fn) { setImmediate(fn); }

function fakeWindow(options) {
  const o = options || {};
  const refuse = o.refuse || [];
  const blobs = new Map();
  let next = 1;
  const started = [];
  const texts = [];

  class Blob {
    constructor(parts) { this.text = parts.join(''); }
  }
  const URL = {
    createObjectURL(blob) { const u = 'blob:null/' + (next++); blobs.set(u, blob.text); return u; },
    revokeObjectURL(u) { blobs.delete(u); }
  };

  class Worker {
    constructor(url) {
      const how = url.startsWith('blob:') ? 'blob' : url.startsWith('data:') ? 'data' : 'other';
      if (refuse.includes(how)) throw new Error('refused: ' + how);
      let text;
      if (how === 'blob') text = blobs.get(url);
      else if (how === 'data') text = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64').toString('utf8');
      if (typeof text !== 'string') throw new Error('no such address');
      texts.push(text);
      this.onmessage = null;
      this.onerror = null;
      this.record = { how, terminated: false, jobs: 0 };
      started.push(this.record);
      const self = this;
      if (o.fail === how) { later(() => { if (self.onerror) self.onerror({ message: 'failed: ' + how, preventDefault() {} }); }); return; }
      const context = {
        postMessage(data, transfer) {
          const copy = structuredClone(data, { transfer: transfer || [] });
          later(() => { if (!self.record.terminated && self.onmessage) self.onmessage({ data: copy }); });
        },
        onmessage: null
      };
      context.self = context;
      vm.createContext(context);
      this.context = context;
      later(() => {
        try { vm.runInContext(text, context); } catch (e) { if (self.onerror) self.onerror({ message: e.message, preventDefault() {} }); }
      });
    }
    postMessage(data) {
      const copy = structuredClone(data);
      this.record.jobs += 1;
      later(() => {
        if (this.record.terminated) return;
        try { this.context.onmessage({ data: copy }); } catch (e) { if (this.onerror) this.onerror({ message: e.message, preventDefault() {} }); }
      });
    }
    terminate() { this.record.terminated = true; }
  }

  const window = {
    Blob, URL,
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    navigator: { hardwareConcurrency: o.cpus === undefined ? 8 : o.cpus },
    setTimeout, clearTimeout, setInterval, clearInterval
  };
  if (o.worker !== false) window.Worker = Worker;
  return { window, started, texts };
}

// Runs a thread's text alone, as fakeWindow does, and gives a function that
// does one job there: -> Promise of the value, or rejects with the error.
function threadAlone(text) {
  const context = { onmessage: null, posted: [] };
  context.self = context;
  context.postMessage = (data) => { context.posted.push(structuredClone(data)); };
  vm.createContext(context);
  vm.runInContext(text, context);
  let id = 0;
  return function job(data) {
    const mine = ++id;
    context.onmessage({ data: { id: mine, job: structuredClone(data) } });
    const answer = context.posted.find((m) => m.id === mine);
    if (!answer) return Promise.reject(new Error('no answer'));
    return answer.error ? Promise.reject(new Error(answer.error)) : Promise.resolve(answer.value);
  };
}

module.exports = { fakeWindow, threadAlone };
