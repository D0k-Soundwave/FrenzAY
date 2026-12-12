// SPDX-License-Identifier: GPL-3.0-or-later
// A small XML reader for the tests: it stands in for the browser's
// DOMParser, giving the parts of a document the app reads (elements with
// nodeType 1, nodeName, localName, attributes and childNodes; text and
// CDATA with nodeType 3 and 4 and nodeValue). Declarations, document types,
// comments and processing instructions are skipped; the five named
// entities and numeric character references are read. A document that is
// not well formed comes back as a single <parsererror> element, as Firefox
// gives it.
'use strict';

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decode(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (all, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    if (NAMED[e] === undefined) throw new Error('unknown entity ' + e);
    return NAMED[e];
  });
}

function element(name) {
  const local = name.indexOf(':') >= 0 ? name.slice(name.indexOf(':') + 1) : name;
  return { nodeType: 1, nodeName: name, localName: local, tagName: name, attributes: [], childNodes: [] };
}

function parse(text) {
  let at = 0;
  const stack = [];
  let root = null;
  const fail = (why) => { throw new Error(why + ' at ' + at); };
  const add = (node) => {
    if (!stack.length) {
      if (node.nodeType === 1 && !root) { root = node; return; }
      if (node.nodeType === 3 && !node.nodeValue.trim()) return;
      fail('content outside the root');
    }
    stack[stack.length - 1].childNodes.push(node);
  };
  while (at < text.length) {
    const lt = text.indexOf('<', at);
    if (lt < 0) { add({ nodeType: 3, nodeValue: decode(text.slice(at)) }); break; }
    if (lt > at) add({ nodeType: 3, nodeValue: decode(text.slice(at, lt)) });
    at = lt;
    if (text.startsWith('<!--', at)) { const e = text.indexOf('-->', at); if (e < 0) fail('open comment'); at = e + 3; continue; }
    if (text.startsWith('<![CDATA[', at)) { const e = text.indexOf(']]>', at); if (e < 0) fail('open CDATA'); add({ nodeType: 4, nodeValue: text.slice(at + 9, e) }); at = e + 3; continue; }
    if (text.startsWith('<?', at)) { const e = text.indexOf('?>', at); if (e < 0) fail('open instruction'); at = e + 2; continue; }
    if (text.startsWith('<!', at)) {
      // A document type, with an internal subset in brackets.
      let depth = 0;
      let i = at + 2;
      for (; i < text.length; i++) {
        if (text[i] === '[') depth++;
        else if (text[i] === ']') depth--;
        else if (text[i] === '>' && depth === 0) break;
      }
      if (i >= text.length) fail('open declaration');
      at = i + 1;
      continue;
    }
    if (text[at + 1] === '/') {
      const e = text.indexOf('>', at);
      if (e < 0) fail('open end tag');
      const name = text.slice(at + 2, e).trim();
      const open = stack.pop();
      if (!open || open.nodeName !== name) fail('end tag ' + name + ' does not match');
      at = e + 1;
      continue;
    }
    const m = /^<([A-Za-z_][\w.:-]*)/.exec(text.slice(at, at + 200));
    if (!m) fail('bad tag');
    const node = element(m[1]);
    at += m[0].length;
    const attr = /^\s+([A-Za-z_][\w.:-]*)\s*=\s*("([^"]*)"|'([^']*)')/;
    for (;;) {
      const a = attr.exec(text.slice(at, at + 4000));
      if (!a) break;
      if (node.attributes.some((x) => x.name === a[1])) fail('attribute twice');
      node.attributes.push({ name: a[1], value: decode(a[3] !== undefined ? a[3] : a[4]) });
      at += a[0].length;
    }
    const end = /^\s*(\/?)>/.exec(text.slice(at, at + 100));
    if (!end) fail('bad tag end');
    at += end[0].length;
    add(node);
    if (!end[1]) stack.push(node);
  }
  if (stack.length) fail('open element ' + stack[stack.length - 1].nodeName);
  if (!root) fail('no root');
  return root;
}

class DOMParser {
  parseFromString(text) {
    try {
      return { documentElement: parse(String(text)) };
    } catch (e) {
      const err = element('parsererror');
      err.childNodes.push({ nodeType: 3, nodeValue: e.message });
      return { documentElement: err };
    }
  }
}

module.exports = { DOMParser };
