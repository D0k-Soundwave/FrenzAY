// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-021, EDT-022, UIX-002, UIX-024. A list drawn again keeps its items in place (dom.js fillKeyed): the
// project panel's instruments, arpeggios and moves lists are drawn again on every change, and an item moved by
// Down (one place, renumbered) must not leave the page for a moment, or the keyboard drops to the page and
// anything pointing at the item loses it. Each item keyed by its place keeps its element, which takes the new
// words and marks; items no longer there go, new ones go in at their place, in order.
'use strict';
const fs = require('fs');
const path = require('path');
const { describe, it, expect, load, REPO_ROOT } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
const App = load('src/ui/dom.js');
const ui = App.ui;
const h = ui.h;

// A list of named items as the project panel draws one: button, place key, chosen mark, number and name.
function draw(doc, names, chosen, clicks) {
  return names.map((name, i) => h(doc, 'button', {
    class: 'list-item' + (i === chosen ? ' ia-chosen' : ''), type: 'button', 'aria-pressed': String(i === chosen), 'data-ia-item': 'a' + (i + 1),
    on: { click: () => clicks.push(i + 1) }
  }, [h(doc, 'span', { class: 'list-num', text: 'A' + (i + 1) }), h(doc, 'span', { class: 'list-name', text: name })]));
}
const shown = (list) => list.children.map((c) => (c.getAttribute('data-ia-item') || c.tagName) + ':' + c.textContent);

describe('a list drawn again keeps its items in place', () => {
  it('Down on the first item: every item stays the same element on the page, the keyboard stays on it, the words and marks change', () => {
    const doc = createDocument();
    const list = doc.body.appendChild(doc.createElement('div'));
    const clicks = [];
    ui.fillKeyed(list, draw(doc, ['A0', 'A1', 'A2'], 0, clicks), 'data-ia-item');
    const before = list.children.slice();
    before[0].focus();
    // Down: the first item moves one place; the choice follows it to the second place.
    ui.fillKeyed(list, draw(doc, ['A1', 'A0', 'A2'], 1, clicks), 'data-ia-item');
    expect(list.children.length).toBe(3);
    list.children.forEach((c, i) => { expect(c).toBe(before[i]); expect(c.isConnected).toBe(true); });
    expect(doc.activeElement).toBe(before[0]);
    expect(shown(list)).toEqual(['a1:A1A1', 'a2:A2A0', 'a3:A3A2']);
    expect(before[0].classList.contains('ia-chosen')).toBe(false);
    expect(before[1].classList.contains('ia-chosen')).toBe(true);
    expect(before[0].getAttribute('aria-pressed')).toBe('false');
    expect(before[1].getAttribute('aria-pressed')).toBe('true');
    // The element kept keeps its own click, once: the new element's is not added to it.
    before[1].dispatchEvent({ type: 'click', bubbles: true });
    expect(clicks).toEqual([2]);
  });

  it('an item added or taken away: the others stay, the new one goes in at its place, the one gone leaves', () => {
    const doc = createDocument();
    const list = doc.body.appendChild(doc.createElement('div'));
    ui.fillKeyed(list, draw(doc, ['A0', 'A1'], -1, []), 'data-ia-item');
    const [one, two] = list.children;
    ui.fillKeyed(list, draw(doc, ['A0', 'A1', 'A2'], -1, []), 'data-ia-item');
    expect(list.children[0]).toBe(one);
    expect(list.children[1]).toBe(two);
    expect(shown(list)).toEqual(['a1:A1A0', 'a2:A2A1', 'a3:A3A2']);
    ui.fillKeyed(list, draw(doc, ['A1'], -1, []), 'data-ia-item');
    expect(list.children.length).toBe(1);
    expect(list.children[0]).toBe(one);
    expect(two.isConnected).toBe(false);
    expect(shown(list)).toEqual(['a1:A1A1']);
  });

  it('an attribute the new element does not have is taken off; an element without the key always goes in new', () => {
    const doc = createDocument();
    const list = doc.body.appendChild(doc.createElement('div'));
    ui.fillKeyed(list, [h(doc, 'button', { 'data-ia-item': 'i0', title: 'old', disabled: true, text: 'x' })], 'data-ia-item');
    const kept = list.children[0];
    ui.fillKeyed(list, [h(doc, 'button', { 'data-ia-item': 'i0', text: 'y' })], 'data-ia-item');
    expect(list.children[0]).toBe(kept);
    expect(kept.getAttribute('data-help-tip')).toBe(null);
    expect(kept.hasAttribute('disabled')).toBe(false);
    expect(kept.textContent).toBe('y');
    // Nothing left: the empty line, then items again (none of them the empty line's element).
    ui.fillKeyed(list, [h(doc, 'p', { class: 'list-empty', text: 'none' })], 'data-ia-item');
    expect(shown(list)).toEqual(['P:none']);
    expect(kept.isConnected).toBe(false);
    const empty = list.children[0];
    ui.fillKeyed(list, [h(doc, 'button', { 'data-ia-item': 'i0', text: 'z' })], 'data-ia-item');
    expect(shown(list)).toEqual(['i0:z']);
    expect(empty.isConnected).toBe(false);
  });

  it('the project panel draws its instruments, arpeggios and moves lists in place, never by emptying them first', () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, 'src/ui/frame.js'), 'utf8');
    ['instruments', 'arpeggios', 'movesList'].forEach((name) => {
      expect(src.indexOf('ui.clear(' + name + ')')).toBe(-1);
      expect(src.indexOf('ui.fillKeyed(' + name + ', ')).not.toBe(-1);
    });
  });

  it('fillSame: a child the same as its new one stays on the page; one that changed, or one of the fresh first, goes in new; the keyboard stays', () => {
    const doc = createDocument();
    const list = doc.body.appendChild(doc.createElement('div'));
    const row = (k, text) => h(doc, 'div', { class: 'row', 'data-row': k }, [h(doc, 'span', { text })]);
    ui.fillSame(list, [row('head', 'H'), row('0', 'a'), row('1', 'b'), row('2', 'c')]);
    const before = list.children.slice();
    before[1].focus();
    const fresh = [row('head', 'H'), row('0', 'a'), row('1', 'B'), row('2', 'c')];
    const now = ui.fillSame(list, fresh, 1);
    expect(now[0]).toBe(fresh[0]);
    expect(now[1]).toBe(before[1]);
    expect(now[2]).toBe(fresh[2]);
    expect(now[3]).toBe(before[3]);
    expect(list.children).toEqual(now);
    expect(before[2].isConnected).toBe(false);
    expect(doc.activeElement).toBe(before[1]);
    expect(list.textContent).toBe('HaBc');
    // Fewer children: the ones past the end go.
    ui.fillSame(list, [row('head', 'H')]);
    expect(list.textContent).toBe('H');
  });
});
