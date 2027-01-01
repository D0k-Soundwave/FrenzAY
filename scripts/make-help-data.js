// SPDX-License-Identifier: GPL-3.0-or-later
// Mirrors the help text (docs/design/help-text.md) into the app's data files:
// src/ui/help/registry-data.js (one entry per help id) and
// src/ui/help/glossary-data.js (the glossary). The wording is the design's;
// change it there and run this again: node scripts/make-help-data.js.
// A test (tests/unit/ui/help-data.test.js) fails when the files are stale.
//
// The product name is written as {app} in the data, as in every string
// (NFR-009), and filled in from the identity file when a card is drawn.
// REUSE-IgnoreStart
// (lines below mention licence tags as text, not as this file's licence)
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SOURCE = path.join(ROOT, 'docs', 'design', 'help-text.md');
const OUT_REGISTRY = path.join(ROOT, 'src', 'ui', 'help', 'registry-data.js');
const OUT_GLOSSARY = path.join(ROOT, 'src', 'ui', 'help', 'glossary-data.js');

// The name as the design text writes it; stored as the placeholder.
const NAME = ['Frenz', 'AY'].join('');

function splitRow(line) {
  let s = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const out = [];
  let cur = '';
  let tick = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && s[i + 1] === '|') { cur += '|'; i++; continue; }
    if (c === '`') tick = !tick;
    if (c === '|' && !tick) { out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  out.push(cur.trim());
  return out;
}

function plain(text) {
  return text.replace(/ ?†/g, '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1').split(NAME).join('{app}').trim();
}

// The label of a menu item, from its menu.item id in the string tables (most are in
// src/ui/strings-menus-en.js; the three of Settings, Look are in src/ui/strings-en.js). An item
// whose words are a shared row's (Edit's Delete, the right-click rows' words) has no menu.item id:
// its card takes the item's own label, as a title left empty gives.
function menuLabel(id) {
  const label = stringLabel('menu.item.' + id);
  return label === 'menu.item.' + id ? '{label}' : label;
}

// The label of an item from the string tables (src/ui/strings-*-en.js): its
// one text, or its Pro text where the two views word it differently.
let stringLabels = null;
function stringLabel(id) {
  if (!stringLabels) {
    stringLabels = {};
    const dir = path.join(ROOT, 'src', 'ui');
    fs.readdirSync(dir).filter(function (f) { return /^strings-.*-en\.js$/.test(f) || f === 'strings-en.js'; }).forEach(function (f) {
      const text = fs.readFileSync(path.join(dir, f), 'utf8');
      text.replace(/'([A-Za-z0-9._-]+)': (?:both\()?'([^']*)'/g, function (all, k, v) { if (!stringLabels[k]) stringLabels[k] = v; return all; });
    });
  }
  return stringLabels[id] || id;
}

function ids(cell) { return cell.replace(/`/g, '').trim(); }

// Ids the design retired with the one complete player (EXP-044, help text
// section CB): the form and player choices, their ready-check lines, and the
// .asm row's fade tick. The design's old rows may still stand in the file;
// no card is made for them.
const RETIRED = [
  'export.form', 'export.form-help', 'export.form-chosen', 'export.form-cannot', 'export.form.compact', 'export.form.lite',
  'export.form.stream', 'export.form.stream-cannot', 'export.form.stream-big', 'export.form.asked', 'export.form.trimmed',
  'export.form.memory', 'export.asm.player', 'export.game.quickest-fallback', 'export.game.fade', 'export.game.fade-help',
  'settings.song-form', 'settings.song-form-help', 'settings.form-help'
];

// Reads every table in the file: { entries, glossary }.
function parse(text) {
  const entries = {};
  const glossary = [];
  const words = {};
  const newerHelp = {};
  let head = null;
  let inGlossary = false;
  text.split(/\r?\n/).forEach(function (line) {
    if (/^## /.test(line)) inGlossary = /^## B\./.test(line) || /Glossary additions/.test(line);
    if (/^### /.test(line)) inGlossary = /Glossary additions/.test(line);
    if (!/^\|/.test(line)) { head = null; return; }
    const c = splitRow(line);
    if (/^[-: ]+$/.test(c[0])) return;
    // A glossary table marked with the dagger ("Term \u2020", help text CA) is read wherever it stands.
    if (c[0] === 'Term \u2020') { head = ['Term'].concat(c.slice(1)); inGlossary = true; return; }
    if (c[0] === 'Help id' || c[0] === 'Id' || c[0] === 'Term' || (c[0] === 'Stand-in' && c[1] === 'Id')) { head = c; return; }
    if (!head) return;
    // A two-column words table: an item's final words, as the string table
    // has them; a card for the same id takes them as its title.
    // A cell may be the words in quotes followed by more about them
    // ('"Open…"; hover help "..."'): the quoted words are the title, and a
    // hover help given there is newer than the card's and replaces it. A
    // cell giving one view's words and another's ('Simple "..."; Pro "..."')
    // is wording only.
    if (head.length === 2 && head[0] === 'Id' && head[1] === 'Words') {
      const wid = ids(c[0]);
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(wid) || !c[1]) return;
      const cell = c[1];
      const lead = /^"([^"]*)"(.*)$/.exec(cell);
      const hover = /hover help "([^"]*)"/.exec(cell);
      if (lead && !lead[2].trim()) words[wid] = lead[1];
      else if (lead) words[wid] = lead[1];
      else if (!/"/.test(cell)) words[wid] = cell;
      if (hover) newerHelp[wid] = hover[1];
      return;
    }
    if (head[0] === 'Term' && inGlossary) {
      if (c.length < 3 || !c[0]) return;
      const same = glossary.filter(function (g) { return g.term.toLowerCase() === plain(c[0]).toLowerCase(); })[0];
      if (same) {
        (c[1] ? c[1].split(',') : []).forEach(function (a) { a = plain(a); if (a && same.aka.indexOf(a) === -1) same.aka.push(a); });
        return; // a term is held once: the first wording stands
      }
      glossary.push({
        term: plain(c[0]),
        aka: c[1] ? c[1].split(',').map(function (a) { return plain(a); }).filter(Boolean) : [],
        plain: plain(c[2]),
        more: c[3] ? plain(c[3]) : ''
      });
      return;
    }
    // "`tab.dur.whole` ... `.sixteenth`": one row for the five note lengths.
    const range = /^`([A-Za-z0-9._-]+).whole` (?:…|...) `.sixteenth`$/.exec(c[0].trim());
    if (range) {
      ['whole', 'half', 'quarter', 'eighth', 'sixteenth'].forEach(function (n) {
        const key = range[1] + '.' + n;
        if (!entries[key]) entries[key] = { title: '{label}', what: plain(c[2] || ''), units: '', terms: [] };
      });
      return;
    }
    const names = head.map(function (n) { return n.toLowerCase(); });
    // A stand-in table: the stand-in, its new id, its words and, where the
    // table has one, a help column; the new id gets the card, titled by its words.
    const standIn = names[0] === 'stand-in';
    const id = ids(standIn ? c[1] : c[0]);
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id)) return;
    let entry = null;
    const helpAt = names.findIndex(function (n) { return /^help\b/.test(n); });
    if (standIn) {
      if (helpAt > 2) entry = { title: c[2], what: c[helpAt] || '', units: '', terms: '' };
    } else if (names[0] === 'help id' && names.length >= 3 && names[2] === 'what it does') {
      entry = { title: c[1], what: c[2], units: c[3] || '', terms: c[4] || '' };
    } else if (names[0] === 'id' && names[2] === 'what it does') {
      entry = { title: c[1], what: c[2], units: c[3] || '', terms: c[4] || '' };
    } else if (names[0] === 'id' && names.length === 2 && names[1] === 'hover help') {
      // A two-column table: the id and its hover help; the title is the item's own label.
      entry = { title: menuLabel(id), what: c[1], units: '', terms: '' };
    } else if (names[0] === 'id' && names.length === 2 && names[1] === 'card') {
      // A two-column table of cards: the title is the item's own label in the string table.
      entry = { title: stringLabel(id), what: c[1], units: '', terms: '' };
    } else if (names[0] === 'id' && names[2] === 'hover help') {
      entry = { title: c[1], what: c[2], units: '', terms: '' };
    } else if (names[0] === 'id' && names[3] === 'hover help') {
      entry = { title: c[1], what: c[3], units: '', terms: '' };
    }
    if (!entry || !entry.what) return; // a row with no explanation is wording, not help
    // "(no label: ...)": the item has no words of its own; the card's title
    // is the item's own label (its aria-label), as a title left empty gives.
    if (/^\((no label|no wording)\b.*\)$/.test(entry.title.trim())) entry.title = '{label}';
    if (entries[id] && entries[id].what) return; // first full row wins
    entries[id] = {
      title: plain(entry.title.replace(/`/g, '')),
      what: plain(entry.what),
      units: plain(entry.units),
      terms: entry.terms ? entry.terms.split(',').map(function (x) { return plain(x.replace(/`/g, '')); }).filter(Boolean) : []
    };
  });
  Object.keys(words).forEach(function (id) {
    if (entries[id] && entries[id].title !== '{label}' && words[id].indexOf('{') === -1) entries[id].title = plain(words[id]);
  });
  // A words row's hover help replaces the card's; where the id has no card,
  // the row is its card, titled by its words (or the item's own label).
  Object.keys(newerHelp).forEach(function (id) {
    if (entries[id]) entries[id].what = plain(newerHelp[id]);
    else entries[id] = { title: words[id] && words[id].indexOf('{') === -1 ? plain(words[id]) : '{label}', what: plain(newerHelp[id]), units: '', terms: [] };
  });
  RETIRED.forEach(function (id) { delete entries[id]; });
  return { entries, glossary };
}

function header(what) {
  return '// SPDX-License-Identifier: GPL-3.0-or-later\n' +
    '// ' + what + ' Made from the help text by scripts/make-help-data.js:\n' +
    '// change the words there, never only here.\n' +
    "'use strict';\n";
}

function build(text) {
  const data = parse(text);
  const registry = header('The help entry for every help id (UIX-016..020).') +
    '(function () {\n  var App = window.App = window.App || {};\n  var ui = App.ui = App.ui || {};\n  var help = ui.help = ui.help || {};\n' +
    '  help.ENTRIES = ' + JSON.stringify(data.entries, null, 1).replace(/\n/g, '\n  ') + ';\n})();\n';
  const glossary = header('The glossary: every term once, in plain words (docs/17 section 5).') +
    '(function () {\n  var App = window.App = window.App || {};\n  var ui = App.ui = App.ui || {};\n  var help = ui.help = ui.help || {};\n' +
    '  help.TERMS = ' + JSON.stringify(data.glossary, null, 1).replace(/\n/g, '\n  ') + ';\n})();\n';
  return { registry, glossary, data };
}

if (require.main === module) {
  const built = build(fs.readFileSync(SOURCE, 'utf8'));
  fs.writeFileSync(OUT_REGISTRY, built.registry);
  fs.writeFileSync(OUT_GLOSSARY, built.glossary);
  console.log('help data: ' + Object.keys(built.data.entries).length + ' entries, ' + built.data.glossary.length + ' terms');
}

module.exports = { build, parse, SOURCE, OUT_REGISTRY, OUT_GLOSSARY };
// REUSE-IgnoreEnd
