// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-008, PLT-014, PLT-019. Roadmap M4.17. Files that load on first use
// are added as ordinary script tags, one after another in their list's order,
// so they work from a folder as from a web address; no import(), no fetch.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/app.js');

// A stand-in document: records each script tag added, and lets the test say
// when each one has run (or failed).
function fakeDocument() {
  const added = [];
  const doc = {
    added,
    head: {
      appendChild(el) { added.push(el); el.parentNode = doc.head; return el; },
      removeChild(el) { el.parentNode = null; const i = added.indexOf(el); if (i !== -1) added.splice(i, 1); },
    },
    createElement(tag) {
      const el = { tagName: tag.toUpperCase(), attrs: {}, listeners: {} };
      el.setAttribute = (k, v) => { el.attrs[k] = v; };
      el.addEventListener = (type, fn) => { el.listeners[type] = fn; };
      return el;
    },
  };
  doc.run = (i) => doc.added[i].listeners.load();
  doc.fail = (i) => doc.added[i].listeners.error(new Error('not found'));
  return doc;
}

const settle = () => new Promise((r) => setTimeout(r, 0));

describe('loading a group of files on first use', () => {
  const groups = { two: ['src/a.js', 'src/b.js'], shares: ['src/b.js', 'src/c.js'] };

  // All of a group's tags are added at once, so the browser reads them side
  // by side; async = false makes them run in the order they were added.
  it('adds all the group\'s files at once as classic script tags that run in order', async () => {
    const doc = fakeDocument();
    const loader = App.createLoader(doc, groups);
    let done = false;
    loader.load('two').then(() => { done = true; });
    expect(doc.added.map((s) => s.src)).toEqual(['src/a.js', 'src/b.js']);
    for (const el of doc.added) {
      expect(el.tagName).toBe('SCRIPT');
      expect(el.async).toBe(false);
      expect(el.type === undefined || el.type === 'text/javascript').toBe(true);
    }
    doc.run(0);
    await settle();
    expect(done).toBe(false);
    doc.run(1);
    await settle();
    expect(done).toBe(true);
  });

  it('a file still loading for another group is not added again, and both groups wait for it', async () => {
    const doc = fakeDocument();
    const loader = App.createLoader(doc, groups);
    let first = false, second = false;
    loader.load('two').then(() => { first = true; });
    loader.load('shares').then(() => { second = true; });
    expect(doc.added.map((s) => s.src)).toEqual(['src/a.js', 'src/b.js', 'src/c.js']);
    doc.run(0); doc.run(2);
    await settle();
    expect([first, second]).toEqual([false, false]);
    doc.run(1);
    await settle();
    expect([first, second]).toEqual([true, true]);
  });

  it('a file that fails does not stop the files after it from running', async () => {
    const doc = fakeDocument();
    const loader = App.createLoader(doc, { three: ['src/a.js', 'src/b.js', 'src/c.js'] });
    const p = loader.load('three');
    let err = null;
    p.catch((e) => { err = e; });
    doc.fail(0);
    await settle();
    expect(err && err.message).toContain('src/a.js');
    expect(doc.added.map((s) => s.src)).toEqual(['src/b.js', 'src/c.js']);
    doc.run(0); doc.run(1);
    await settle();
    // Asked again, only the file that failed is added.
    const retry = loader.load('three');
    expect(doc.added.map((s) => s.src)).toEqual(['src/b.js', 'src/c.js', 'src/a.js']);
    doc.run(2);
    await retry;
    expect(loader.loaded('three')).toBe(true);
  });

  it('a group asked for again is not loaded again', async () => {
    const doc = fakeDocument();
    const loader = App.createLoader(doc, groups);
    const first = loader.load('two');
    const again = loader.load('two');
    expect(again).toBe(first);
    doc.run(0); await settle(); doc.run(1); await settle();
    await loader.load('two');
    expect(doc.added.length).toBe(2);
    expect(loader.loaded('two')).toBe(true);
  });

  it('a file already loaded by another group is not added twice', async () => {
    const doc = fakeDocument();
    const loader = App.createLoader(doc, groups);
    loader.load('two');
    doc.run(0); await settle(); doc.run(1); await settle();
    const p = loader.load('shares');
    expect(doc.added.map((s) => s.src)).toEqual(['src/a.js', 'src/b.js', 'src/c.js']);
    doc.run(2);
    await p;
  });

  it('a file that fails stops the group, says which file, and can be tried again', async () => {
    const doc = fakeDocument();
    const loader = App.createLoader(doc, groups);
    const p = loader.load('two');
    doc.run(0); await settle();
    doc.fail(1);
    let err = null;
    await p.catch((e) => { err = e; });
    expect(err && err.message).toContain('src/b.js');
    expect(loader.loaded('two')).toBe(false);
    // The failed tag is taken away; the next try adds only what did not run.
    expect(doc.added.map((s) => s.src)).toEqual(['src/a.js']);
    const retry = loader.load('two');
    expect(doc.added.map((s) => s.src)).toEqual(['src/a.js', 'src/b.js']);
    doc.run(1);
    await retry;
    expect(loader.loaded('two')).toBe(true);
  });

  it('a style sheet in a group is added as a stylesheet link, in its place in the order', async () => {
    const doc = fakeDocument();
    const loader = App.createLoader(doc, { styled: ['src/a.js', 'src/a.css'] });
    const p = loader.load('styled');
    doc.run(0); await settle();
    const link = doc.added[1];
    expect([link.tagName, link.rel, link.href]).toEqual(['LINK', 'stylesheet', 'src/a.css']);
    doc.run(1);
    await p;
    expect(loader.loaded('styled')).toBe(true);
  });

  // The tablet and phone sheets are written to come after every other sheet
  // (their rules override the rest at the same weight), so a sheet loaded on
  // first use goes in before them, never after.
  it('a style sheet loaded on first use goes in before the tablet and phone sheets', async () => {
    const doc = fakeDocument();
    const layout = { tagName: 'LINK', href: 'src/ui/tablet.css' };
    doc.head.insertBefore = (el, before) => { doc.added.push(el); el.parentNode = doc.head; el.before = before; return el; };
    doc.querySelector = (sel) => (sel === 'link[rel="stylesheet"][href$="src/ui/tablet.css"], link[rel="stylesheet"][href$="src/ui/phone.css"]' ? layout : null);
    const loader = App.createLoader(doc, { styled: ['src/a.js', 'src/a.css'], tablet: ['src/ui/tablet.css'] });
    loader.load('styled');
    expect(doc.added[0].before).toBe(undefined);
    expect([doc.added[1].href, doc.added[1].before]).toEqual(['src/a.css', layout]);
    // A layout sheet itself still goes last.
    doc.querySelector = () => null;
    loader.load('tablet');
    expect([doc.added[2].href, doc.added[2].before]).toEqual(['src/ui/tablet.css', undefined]);
  });

  it('a style sheet the page already links is not added again, and counts as loaded', async () => {
    const doc = fakeDocument();
    doc.querySelector = (sel) => (sel === 'link[rel="stylesheet"][href="src/a.css"]' ? { tagName: 'LINK' } : null);
    const loader = App.createLoader(doc, { styled: ['src/a.css', 'src/b.css'] });
    const p = loader.load('styled');
    expect(doc.added.map((s) => s.href)).toEqual(['src/b.css']);
    doc.run(0);
    await p;
    expect(loader.loaded('styled')).toBe(true);
  });

  it('an unknown group is refused without adding anything', async () => {
    const doc = fakeDocument();
    const loader = App.createLoader(doc, groups);
    let err = null;
    await loader.load('nothing').catch((e) => { err = e; });
    expect(err && err.message).toContain('nothing');
    expect(doc.added.length).toBe(0);
  });

  it('the app\'s own loader uses the app\'s own lists', () => {
    expect(typeof App.load).toBe('function');
    expect(typeof App.loaded).toBe('function');
    expect(App.loaded('formats')).toBe(false);
  });
});
