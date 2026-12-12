// SPDX-License-Identifier: GPL-3.0-or-later
// Command search (UIX-006), without the page: matching what is typed to the
// commands, ranking them, remembering what was run last, and the History
// panel's time words. An entry is { id, label, words, stage, keys, group },
// group being 'commands' or 'help'.
//
// Loaded with the palette on first use.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var KEEP = 8;

  function tokens(query) { return String(query || '').toLowerCase().split(/\s+/).filter(Boolean); }

  // Where a token matches a label: { at, word } with word true at the start
  // of a word; null for no match.
  function find(label, token) {
    var at = label.indexOf(token);
    var first = -1;
    while (at !== -1) {
      if (at === 0 || /[^a-z0-9]/.test(label.charAt(at - 1))) return { at: at, word: true };
      if (first === -1) first = at;
      at = label.indexOf(token, at + 1);
    }
    return first === -1 ? null : { at: first, word: false };
  }

  function merge(marks) {
    marks.sort(function (a, b) { return a[0] - b[0]; });
    var out = [];
    marks.forEach(function (m) {
      var last = out[out.length - 1];
      if (last && m[0] <= last[1]) last[1] = Math.max(last[1], m[1]);
      else out.push([m[0], m[1]]);
    });
    return out;
  }

  // The matches for what was typed, best first. recent: ids, latest first.
  // With nothing typed: the recent ones first, then the rest in order.
  function search(entries, query, recent) {
    var words = tokens(query);
    recent = recent || [];
    var rows = [];
    entries.forEach(function (entry, order) {
      var label = entry.label.toLowerCase();
      var extra = (entry.words || '').toLowerCase();
      var score = 0, marks = [], ok = true;
      for (var i = 0; i < words.length && ok; i++) {
        var hit = find(label, words[i]);
        if (hit) {
          score += (hit.at === 0 ? 100 : hit.word ? 50 : 20) - hit.at * 0.1;
          marks.push([hit.at, hit.at + words[i].length]);
        } else if (extra.indexOf(words[i]) !== -1) score += 5;
        else ok = false;
      }
      if (!ok) return;
      var seen = recent.indexOf(entry.id);
      if (seen !== -1 && words.length) score += 30 - seen;
      rows.push({ entry: entry, score: score, order: order, marks: merge(marks), recent: seen !== -1 && !words.length, seen: seen });
    });
    if (!words.length) {
      rows.sort(function (a, b) {
        if (a.recent !== b.recent) return a.recent ? -1 : 1;
        return a.recent ? a.seen - b.seen : a.order - b.order;
      });
    } else {
      rows.sort(function (a, b) { return b.score - a.score || a.order - b.order; });
    }
    return rows;
  }

  // The list as the board groups it: the best match, then the commands, then help.
  function sections(rows) {
    if (!rows.length) return [];
    var out = [{ id: 'best', rows: [rows[0]] }];
    var rest = rows.slice(1);
    var commands = rest.filter(function (r) { return r.entry.group !== 'help'; });
    var help = rest.filter(function (r) { return r.entry.group === 'help'; });
    if (commands.length) out.push({ id: 'commands', rows: commands });
    if (help.length) out.push({ id: 'help', rows: help });
    return out;
  }

  function remember(list, id) {
    return [id].concat((list || []).filter(function (x) { return x !== id; })).slice(0, KEEP);
  }

  function cleanRecent(value) {
    var out = [];
    (Array.isArray(value) ? value : []).forEach(function (x) {
      if (typeof x === 'string' && x && out.indexOf(x) === -1 && out.length < KEEP) out.push(x);
    });
    return out;
  }

  function clock(time) {
    var d = new Date(time);
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return two(d.getHours()) + ':' + two(d.getMinutes());
  }

  ui.paletteModel = { KEEP: KEEP, search: search, sections: sections, remember: remember, cleanRecent: cleanRecent, clock: clock };
})();
