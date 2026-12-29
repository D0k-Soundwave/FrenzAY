// SPDX-License-Identifier: GPL-3.0-or-later
// The one shared menu part (UIX-037, NFR-011; boards desktop-208 and desktop-211, menus.md): every
// menu, top or right-click, is drawn from these pieces, so a row, its key, a separator, a heading,
// Show more, the keys that move through a menu and the pop-out beside a list of names look and act
// the same everywhere.
//
// Row types: item, check, choice (one of a set), sub (opens a short list under it; never a third
// level), heading and separator. The key text sits muted at the right, never in the label. A row
// that cannot apply is left out by the caller, never drawn greyed.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var ROLE = { item: 'menuitem', check: 'menuitemcheckbox', choice: 'menuitemradio', sub: 'menuitem' };

  // A key as the aria-keyshortcuts attribute says it: "Ctrl+Shift+D" -> "Control+Shift+D",
  // "Shift+Page Up" -> "Shift+PageUp", "Alt+1 to 5" -> "Alt+1 Alt+2 Alt+3 Alt+4 Alt+5"; keys given
  // as a list ("Ctrl+Y, Ctrl+Shift+Z") are each said.
  function one(k) { return k.replace(/Ctrl/g, 'Control').replace(/Page Up/g, 'PageUp').replace(/Page Down/g, 'PageDown').replace(/\s+/g, ''); }
  function ariaKeys(text) {
    return String(text).split(/,\s*/).map(function (k) {
      var m = /^(.*?)(\d) to (\d)$/.exec(k);
      if (!m) return one(k);
      var out = [];
      for (var i = +m[2]; i <= +m[3]; i++) out.push(one(m[1] + i));
      return out.join(' ');
    }).join(' ');
  }

  // One row. r: {
  //   kind: 'item' (default), 'check', 'choice' or 'sub'; role: the ARIA role where it differs;
  //   text: the label's words; key: the key text, or null for none;
  //   run: what a click does (null: the row is drawn off, for the few callers that still need it);
  //   on: check and choice, whether it is on; mark: keep a slot for the tick (the menu holds checks);
  //   tick: 'mark' (the top menus' tick slot) or 'tick' (the right-click menus' own);
  //   why: the help row saying why it is off (the row stays in reach of the pointer);
  //   help: its own help row; cls: more classes; attrs: more attributes }
  function row(doc, r) {
    var h = ui.h;
    var kind = r.kind || 'item';
    var role = r.role || ROLE[kind] || 'menuitem';
    var attrs = {
      class: 'menu-item' + (r.cls ? ' ' + r.cls : ''), type: 'button', role: role,
      disabled: !r.run && !r.why, 'aria-disabled': r.why ? 'true' : undefined,
      'aria-keyshortcuts': r.key ? ariaKeys(r.key) : undefined,
      'aria-haspopup': kind === 'sub' ? 'true' : undefined, 'aria-expanded': kind === 'sub' ? 'false' : undefined,
      'data-help': r.why || r.help || undefined,
      on: r.run ? { click: r.run } : undefined
    };
    if (role !== 'menuitem') attrs['aria-checked'] = String(!!r.on);
    if (r.attrs) Object.keys(r.attrs).forEach(function (k) { attrs[k] = r.attrs[k]; });
    var tick = null;
    if (r.tick === 'tick') tick = h(doc, 'span', { class: 'menu-tick', 'aria-hidden': 'true' });
    else if (r.mark) tick = h(doc, 'span', { class: 'menu-mark', 'aria-hidden': 'true' }, r.on ? [ui.icon(doc, 'tick', 12)] : []);
    return h(doc, 'button', attrs, [
      tick,
      h(doc, 'span', { class: 'menu-label', text: r.text }),
      r.key ? h(doc, 'span', { class: 'menu-key', 'aria-hidden': 'true', text: r.key }) : null,
      kind === 'sub' ? h(doc, 'span', { class: 'menu-arrow', 'aria-hidden': 'true' }, [ui.icon(doc, 'right', 12)]) : null
    ]);
  }
  // The one separator and the one heading over a set of rows.
  function line(doc, attrs) {
    var a = { class: 'menu-line', role: 'separator' };
    if (attrs) Object.keys(attrs).forEach(function (k) { a[k] = attrs[k]; });
    return ui.h(doc, 'div', a);
  }
  function heading(doc, text, attrs) {
    var a = { class: 'menu-heading', role: 'presentation', text: text };
    if (attrs) Object.keys(attrs).forEach(function (k) { a[k] = attrs[k]; });
    return ui.h(doc, 'div', a);
  }
  // A list of rows that is a menu (a column of the Menu panel): attrs as ui.h takes them.
  function list(doc, attrs, children) {
    var a = { role: 'menu' };
    Object.keys(attrs || {}).forEach(function (k) { a[k] = attrs[k]; });
    return ui.h(doc, 'div', a, children);
  }
  // A menu that opens over the page from an anchor: ui.popover with the menu role.
  function popup(anchor, o) {
    var p = {};
    Object.keys(o || {}).forEach(function (k) { p[k] = o[k]; });
    p.role = 'menu';
    return ui.popover(anchor, p);
  }

  // A menu's Show more form for Simple (menus.md, "Always reachable" 4): a separator, the Show more
  // row, and the place its rows come in, under it. rows(): the rows to show; more, less: its words.
  // -> the elements to add at the menu's foot.
  function showMore(doc, o) {
    var h = ui.h;
    var host = h(doc, 'div', { class: 'menu-more' });
    var shown = false;
    var more = h(doc, 'button', { class: 'menu-item menu-show-more', type: 'button', role: 'menuitem', 'aria-expanded': 'false', 'data-help': 'simple.show-more' }, [
      h(doc, 'span', { class: 'menu-label', text: o.more }),
      h(doc, 'span', { class: 'menu-arrow', 'aria-hidden': 'true' }, [ui.icon(doc, 'down', 12)])
    ]);
    more.addEventListener('click', function () {
      shown = !shown;
      ui.clear(host);
      if (shown) o.rows().forEach(function (e) { host.appendChild(e); });
      more.setAttribute('aria-expanded', String(shown));
      more.querySelector('.menu-label').textContent = shown ? o.less : o.more;
      ui.clear(more.querySelector('.menu-arrow')).appendChild(ui.icon(doc, shown ? 'up' : 'down', 12));
    });
    return o.after ? [line(doc), more, host] : [more, host];
  }

  // The rows of a menu that can be used now.
  function enabled(host) {
    return Array.prototype.filter.call(host.querySelectorAll('[role^=menuitem]'), function (b) { return !b.disabled; });
  }
  // The keys of a menu (menus.md, "Always reachable" 5): Up and Down move through the rows, round
  // the ends, Home and End go to the first and last; Left and Right go to o.left and o.right where
  // given (out of a sub-list, or to the menu beside). Escape is the popover's. o.rows(): the rows to
  // move through (default: the menu's rows that can be used).
  function keys(el, o) {
    var opts = o || {};
    el.addEventListener('keydown', function (event) {
      var key = event.key;
      var doc = el.ownerDocument;
      if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Home' || key === 'End') {
        event.preventDefault();
        var rows = opts.rows ? opts.rows(doc.activeElement) : enabled(el);
        if (!rows.length) return;
        var at = rows.indexOf(doc.activeElement);
        var next = key === 'Home' ? 0 : key === 'End' ? rows.length - 1
          : key === 'ArrowDown' ? (at + 1) % rows.length : (at <= 0 ? rows.length - 1 : at - 1);
        rows[next].focus();
      } else if ((key === 'ArrowRight' && opts.right) || (key === 'ArrowLeft' && opts.left)) {
        if ((key === 'ArrowRight' ? opts.right : opts.left)(doc.activeElement) !== false) event.preventDefault();
      }
    });
  }

  // The pop-out beside a list of names (the Menu panel): pointing at a name chooses it at once,
  // except while the pointer is moving towards the open list: then a name passed on the way does not
  // swap the list, and only resting on it does. Towards means the pointer's newest point lies inside
  // the triangle from its point a few moves back to the top and bottom corners of the open list's
  // near edge. A pointer moving towards the open items is judged from its newest few points: three,
  // the fewest that give a direction steadier than one jittery step. It has stopped on a name once
  // no move has come for 300 ms: a hand still moving reports a move every 8 to 16 ms (a mouse polled
  // at 60 to 125 Hz), so 300 ms is a pause, and still short enough to read as at once.
  // o: { heads: the name rows, chosen(): the index open now, column(): the open list's element,
  //   choose(index): opens that one, alive(): whether the panel is still open }. -> { stop() }.
  var AIM_POINTS = 3;
  var AIM_REST_MS = 300;
  function popOut(el, o) {
    var track = [];
    var aimTimer = null;
    var overHead = -1;
    function stop() { if (aimTimer) { window.clearTimeout(aimTimer); aimTimer = null; } }
    function side(p, a, b) { return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x); }
    function towardsItems() {
      var column = o.column();
      if (!column || track.length < 2) return false;
      var from = track[0];
      var at = track[track.length - 1];
      var r = column.getBoundingClientRect();
      if (!(at.x > from.x) || at.x >= r.left) return false;
      var top = { x: r.left, y: r.top };
      var bottom = { x: r.left, y: r.bottom };
      var s1 = side(at, from, top);
      var s2 = side(at, top, bottom);
      var s3 = side(at, bottom, from);
      return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
    }
    el.addEventListener('mousemove', function (event) {
      track.push({ x: event.clientX, y: event.clientY });
      if (track.length > AIM_POINTS) track.shift();
      var head = event.target && event.target.closest ? event.target.closest('.menu-name') : null;
      overHead = head ? o.heads.indexOf(head) : -1;
      if (overHead === -1 || overHead === o.chosen()) { stop(); return; }
      if (towardsItems()) {
        stop();
        aimTimer = window.setTimeout(function () {
          aimTimer = null;
          if (overHead !== -1 && overHead !== o.chosen() && o.alive()) o.choose(overHead);
        }, AIM_REST_MS);
        return;
      }
      stop();
      o.choose(overHead);
    });
    el.addEventListener('mouseleave', function () { overHead = -1; stop(); });
    return { stop: stop };
  }

  // The rows every right-click menu shares, in their order (menus.md section 2; board desktop-211):
  // Cut, Copy, Paste, Duplicate, Delete, each the Edit menu's own command with one name and one key.
  // The command table (menu-model.js) takes these five commands' words and keys from here, so the two
  // never differ; here because the right-click menus open before the menus' group has loaded.
  // { rule: the shared layer's rule, cmd: the command, word, key: string ids }. What is this? ends
  // every right-click menu (WHAT).
  var ITEM_ROWS = [
    { rule: 'cut', cmd: 'edit.cut', word: 'menu.item.edit.cut', key: 'menu.key.edit.cut' },
    { rule: 'copy', cmd: 'edit.copy', word: 'menu.item.edit.copy', key: 'menu.key.edit.copy' },
    { rule: 'paste', cmd: 'edit.paste', word: 'menu.item.edit.paste', key: 'menu.key.edit.paste' },
    { rule: 'duplicate', cmd: 'edit.duplicate', word: 'edit.duplicate', key: 'menu.key.edit.duplicate' },
    { rule: 'remove', cmd: 'edit.clear', word: 'touch.delete', key: 'menu.key.edit.clear' }
  ];
  var WHAT = { cmd: 'item.what', word: 'menu.what' };

  ui.menuPart = { ITEM_ROWS: ITEM_ROWS, WHAT: WHAT, row: row, line: line, heading: heading, list: list, popup: popup, showMore: showMore, keys: keys, enabled: enabled, popOut: popOut, ariaKeys: ariaKeys };
})();
