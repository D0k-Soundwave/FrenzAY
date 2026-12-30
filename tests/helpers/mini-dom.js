// SPDX-License-Identifier: GPL-3.0-or-later
// A very small stand-in for the page, enough to build a screen and read what it drew (elements, attributes,
// classes, text, simple selectors, events). Not a browser: no layout, so sizes are zero.
'use strict';

class Node_ {
  constructor(doc, tag) {
    this.ownerDocument = doc; this.tagName = tag.toUpperCase(); this.nodeName = this.tagName; this.attributes = [];
    this.childNodes = []; this.parentNode = null; this.listeners = {}; this.hidden = false; this.disabled = false; this.value = ''; this.defaultValue = '';
    this._text = null; this.style = { _p: {}, setProperty(k, v) { this._p[k] = v; }, getPropertyValue(k) { return this._p[k] || ''; } };
    const self = this;
    this.classList = {
      add(c) { const l = self.className.split(/\s+/).filter(Boolean); if (!l.includes(c)) l.push(c); self.className = l.join(' '); },
      remove(c) { self.className = self.className.split(/\s+/).filter((x) => x && x !== c).join(' '); },
      toggle(c, on) { const has = self.className.split(/\s+/).includes(c); const want = on === undefined ? !has : on; this[want ? 'add' : 'remove'](c); return want; },
      contains(c) { return self.className.split(/\s+/).includes(c); }
    };
    this.className = '';
  }
  get children() { return this.childNodes.filter((c) => c.nodeType === 1); }
  get nodeType() { return this.tagName === '#TEXT' ? 3 : 1; }
  get firstChild() { return this.childNodes[0] || null; }
  get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === this.ownerDocument.documentElement; }
  get textContent() { return this.tagName === '#TEXT' ? this._text : this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) { this.childNodes.forEach((c) => { c.parentNode = null; }); this.childNodes = []; if (v !== '' && v !== null) this.appendChild(this.ownerDocument.createTextNode(String(v))); }
  appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.childNodes.push(c); return c; }
  insertBefore(c, ref) {
    if (!ref) return this.appendChild(c);
    if (c.parentNode) c.parentNode.removeChild(c);
    const i = this.childNodes.indexOf(ref);
    if (i < 0) throw new Error('insertBefore: the reference is not a child');
    c.parentNode = this; this.childNodes.splice(i, 0, c); return c;
  }
  removeChild(c) { const i = this.childNodes.indexOf(c); if (i >= 0) this.childNodes.splice(i, 1); c.parentNode = null; return c; }
  replaceWith(n) { const p = this.parentNode; const i = p.childNodes.indexOf(this); p.childNodes[i] = n; n.parentNode = p; this.parentNode = null; }
  contains(n) { while (n) { if (n === this) return true; n = n.parentNode; } return false; }
  // The same tag, class, attributes, hidden, style and contents, as the page's isEqualNode (ui.fillSame).
  isEqualNode(o) {
    if (!o || o.tagName !== this.tagName || o._text !== this._text || (o.className || '') !== (this.className || '') || !!o.hidden !== !!this.hidden) return false;
    const attrs = (n) => n.attributes.filter((a) => a.name !== 'class').map((a) => a.name + '=' + a.value).sort().join('\n');
    const styleOf = (n) => JSON.stringify(Object.keys(n.style).filter((k) => k !== '_p' && typeof n.style[k] !== 'function').sort().map((k) => [k, n.style[k]]).concat(Object.keys(n.style._p).sort().map((k) => [k, n.style._p[k]])));
    if (attrs(o) !== attrs(this) || styleOf(o) !== styleOf(this) || o.childNodes.length !== this.childNodes.length) return false;
    return this.childNodes.every((c, i) => c.isEqualNode(o.childNodes[i]));
  }
  setAttribute(k, v) { const a = this.attributes.find((x) => x.name === k); if (a) a.value = String(v); else this.attributes.push({ name: k, value: String(v) }); if (k === 'value') this.value = String(v); if (k === 'class') this.className = String(v); }
  getAttribute(k) { if (k === 'class') return this.className || null; const a = this.attributes.find((x) => x.name === k); return a ? a.value : null; }
  removeAttribute(k) { this.attributes = this.attributes.filter((x) => x.name !== k); }
  hasAttribute(k) { return this.getAttribute(k) !== null; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  removeEventListener(t, f) { this.listeners[t] = (this.listeners[t] || []).filter((x) => x !== f); }
  dispatchEvent(e) {
    e.target = e.target || this;
    for (let n = this; n; n = n.parentNode) { (n.listeners[e.type] || []).slice().forEach((f) => f.call(n, e)); if (!e.bubbles) break; }
    return true;
  }
  matches(sel) {
    return sel.split(',').some((part) => {
      const m = part.trim().match(/^([a-zA-Z0-9]*)((?:\.[\w-]+|\[[^\]]+\])*)$/);
      if (!m) return false;
      if (m[1] && m[1].toUpperCase() !== this.tagName) return false;
      const rest = m[2].match(/\.[\w-]+|\[[^\]]+\]/g) || [];
      return rest.every((r) => {
        if (r[0] === '.') return this.classList.contains(r.slice(1));
        const q = r.slice(1, -1).match(/^([\w-]+)(?:="?([^"]*)"?)?$/);
        const v = this.getAttribute(q[1]);
        return q[2] === undefined ? v !== null : v === q[2];
      });
    });
  }
  closest(sel) { for (let n = this; n && n.nodeType === 1; n = n.parentNode) if (n.matches(sel)) return n; return null; }
  querySelectorAll(sel) {
    const parts = sel.split(/\s+/);
    const out = [];
    const walk = (n, depth) => {
      n.children.forEach((c) => {
        const d = depth < parts.length && c.matches(parts[depth]) ? depth + 1 : depth;
        if (d === parts.length) out.push(c);
        walk(c, d === parts.length ? depth : d);
      });
    };
    walk(this, 0);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; }
  getClientRects() { return []; }
  focus() { this.ownerDocument.activeElement = this; }
  select() {}
  scrollIntoView() {}
  setPointerCapture() {}
  get offsetWidth() { return 0; }
  get clientWidth() { return 0; }
}

function createDocument() {
  const doc = {};
  doc.createElement = (t) => new Node_(doc, t);
  doc.createElementNS = (ns, t) => new Node_(doc, t);
  doc.createTextNode = (s) => { const n = new Node_(doc, '#text'); n._text = s; return n; };
  doc.documentElement = new Node_(doc, 'html');
  doc.body = new Node_(doc, 'body');
  doc.documentElement.appendChild(doc.body);
  doc.activeElement = doc.body;
  doc.listeners = {};
  doc.addEventListener = (t, f) => { (doc.listeners[t] = doc.listeners[t] || []).push(f); };
  doc.removeEventListener = (t, f) => { doc.listeners[t] = (doc.listeners[t] || []).filter((x) => x !== f); };
  return doc;
}

module.exports = { createDocument };
