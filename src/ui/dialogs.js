// SPDX-License-Identifier: GPL-3.0-or-later
// Dialogs for keeping songs (docs/design/saving.md 7): "Restore your work"
// at start, as on board desktop-24, and Earlier copies of the open song.
// Both come over the frame in either view. All wording is from the text
// table.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var made = 0;

  // On a phone a dialog's button row is pinned to the foot of the sheet: the
  // head and the row stay, and only what lies between them scrolls (so the
  // row is never in the middle of the content and nothing is hidden under
  // it). Done by structure, whatever a dialog builds or redraws inside
  // itself: the last button row is made the last child of the box, and
  // everything else after the head goes into one scrolling part.
  function pinFooter(box, root) {
    var doc = box.ownerDocument;
    var busy = false;
    function arrange() {
      if (busy || root.getAttribute('data-layout') !== 'phone') return;
      // The last row that has a button showing (a dialog may keep an earlier
      // row whose buttons are hidden once a later row takes over).
      var rows = Array.prototype.slice.call(box.querySelectorAll('.dialog-buttons'));
      var showing = rows.filter(function (r) { return r.querySelector('button:not([hidden])'); });
      var foot = (showing.length ? showing : rows).pop() || null;
      if (!foot) return;
      var head = box.firstElementChild;
      var scroll = null;
      Array.prototype.forEach.call(box.children, function (c) { if (c.classList.contains('dialog-scroll')) scroll = c; });
      var stray = Array.prototype.filter.call(box.children, function (c) { return c !== head && c !== scroll && c !== foot; });
      if (scroll && !stray.length && foot.parentNode === box && box.lastElementChild === foot && scroll.nextElementSibling === foot) return;
      busy = true;
      var active = doc.activeElement;
      if (!scroll) { scroll = doc.createElement('div'); scroll.className = 'dialog-scroll'; box.insertBefore(scroll, head.nextSibling); }
      stray.forEach(function (c) { scroll.appendChild(c); });
      box.appendChild(foot);
      if (active && active !== doc.activeElement && active.focus && box.contains(active)) active.focus();
      busy = false;
    }
    arrange();
    if (typeof doc.defaultView.MutationObserver === 'function') {
      new doc.defaultView.MutationObserver(function () { arrange(); }).observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    }
  }

  // A modal dialog in the app's root. Keys pressed in it stay in it, so the
  // frame's own keys (Space plays, Ctrl+Z undoes) do not act behind it.
  // options: { name, cls, icon, build(close) -> [elements], escape: fn(close) or null }
  // The main button (class primary) has the focus when it opens.
  // Returns { close }.
  function openDialog(root, options) {
    var doc = root.ownerDocument;
    var h = ui.h;
    made += 1;
    var titleId = 'dialog-title-' + made;
    var before = doc.activeElement;
    var backdrop = null;
    function close() {
      if (!backdrop) return;
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      backdrop = null;
      if (before && before !== doc.body && before.focus && doc.contains(before)) { before.focus(); return; }
      // The dialog was opened from a menu that has closed since: focus goes back to the menus.
      // Opened by a key from the page (Settings), nothing to go back to: the first of the menus' own button, the Menu button or More that shows.
      if (doc.activeElement === doc.body) {
        var entries = ['nav.menus button.menu', '.menu-button', '.more-button'];
        for (var i = 0; i < entries.length; i++) {
          var entry = root.querySelector(entries[i]);
          if (entry && entry.getClientRects().length && doc.defaultView.getComputedStyle(entry).visibility !== 'hidden') { entry.focus(); return; }
        }
      }
      if (before && before.focus && doc.contains(before)) before.focus();
    }
    var parts = options.build(close);
    // The dialog (the backdrop) holds a reading region (the box), so a screen reader reads the words.
    var box = h(doc, 'div', { class: 'dialog ' + (options.cls || ''), role: 'document' }, [
      h(doc, 'div', { class: 'dialog-head' }, [
        options.icon ? ui.icon(doc, options.icon, 22) : null,
        h(doc, 'h2', { id: titleId, class: 'dialog-title', text: options.name }),
        // A close button at the right of the head, where options.closeLabel is given.
        options.closeLabel ? h(doc, 'button', {
          class: options.closeText ? 'dialog-close dialog-close-text button' : 'dialog-close', type: 'button', 'aria-label': options.closeLabel, 'data-help': options.closeHelp,
          on: { click: function () { if (options.escape) options.escape(close); else close(); } }
        }, options.closeText ? [doc.createTextNode(options.closeLabel)] : [ui.icon(doc, 'close', 16)]) : null
      ])
    ].concat(parts));
    pinFooter(box, root);
    backdrop = h(doc, 'div', { class: 'dialog-backdrop', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId }, [box]);
    backdrop.addEventListener('keydown', function (event) {
      event.stopPropagation();
      if (event.key === 'Escape' && options.escape) { event.preventDefault(); options.escape(close); return; }
      if (event.key !== 'Tab') return;
      // Focus goes round inside the dialog.
      var stops = Array.prototype.filter.call(box.querySelectorAll('button, [href], input, select, textarea'), function (el) { return !el.disabled; });
      if (!stops.length) return;
      var first = stops[0], last = stops[stops.length - 1];
      if (event.shiftKey && doc.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && doc.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    root.appendChild(backdrop);
    (box.querySelector('.primary') || box.querySelector('button') || box).focus();
    return { close: close };
  }

  // Find anything (Simple view): a field and the commands that match what
  // is typed; Enter or a click runs the first or the chosen one.
  // options: { items: [{ label, words, run, stage, keys }] }
  function showFind(root, options) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t;
    var list = h(doc, 'div', { class: 'find-list', role: 'listbox', 'aria-label': t('top.search.field', null, 'simple') });
    var field, handle;
    function matches() {
      var q = field.value.trim().toLowerCase();
      return options.items.filter(function (i) { return !q || (i.label + ' ' + (i.words || '')).toLowerCase().indexOf(q) !== -1; });
    }
    function go(item) { handle.close(); item.run(); }
    function draw() {
      ui.clear(list);
      var found = matches();
      if (!found.length) list.appendChild(h(doc, 'p', { class: 'find-none', text: t('find.none') }));
      found.forEach(function (item) {
        // The command, the part of the app it is in, and its key (UIX-006).
        list.appendChild(h(doc, 'button', { class: 'find-item', type: 'button', role: 'option', on: { click: function () { go(item); } } }, [
          h(doc, 'span', { class: 'find-label', text: item.label }),
          item.stage ? h(doc, 'span', { class: 'find-stage', text: ' \u00b7 ' + item.stage }) : null,
          item.keys ? h(doc, 'kbd', { class: 'find-keys', text: item.keys }) : null
        ]));
      });
    }
    handle = openDialog(root, {
      name: t('top.search.field', null, 'simple'), cls: 'find', closeLabel: t('common.close'), closeText: true, closeHelp: 'simple.find',
      escape: function (close) { close(); },
      build: function () {
        field = h(doc, 'input', { class: 'find-field', type: 'search', 'aria-label': t('top.search.field', null, 'simple'), on: {
          input: draw,
          keydown: function (e) { if (e.key === 'Enter') { var f = matches(); if (f.length) { e.preventDefault(); go(f[0]); } } }
        } });
        draw();
        return [h(doc, 'div', { class: 'find-body' }, [field, list])];
      }
    });
    field.focus();
    return handle;
  }
  ui.showFind = showFind;

  // One row of a list of copies: the song's name, when, and what it does.
  function copyRow(doc, copy, now, action) {
    var h = ui.h, t = ui.t;
    return h(doc, 'button', { class: 'copy-row', type: 'button', 'data-help': action.help, on: { click: action.click } }, [
      h(doc, 'span', { class: 'copy-name', text: copy.title || t('song') }),
      h(doc, 'span', { class: 'copy-time', text: ui.timeAgo(copy.time, now) }),
      action.text ? h(doc, 'span', { class: 'copy-action', text: action.text }) : null
    ]);
  }

  // "Restore your work" (saving.md 7, board desktop-24).
  // offer: from songFiles.startOffer(). choose(songId, seq) restores one;
  // decline() is Don't restore. view: 'pro' or 'simple', for the wording.
  function showRestore(root, offer, handlers, now, view) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t;
    var first = offer.first;
    var name = first.title || t('song');
    var ago = ui.timeAgo(first.time, now);
    var changed = typeof first.seconds === 'number'
      ? t('restore.changed', { ago: ago, length: ui.songLength(first.seconds) })
      : t('restore.changed.short', { ago: ago });
    return openDialog(root, {
      name: t('restore.offer'), cls: 'restore', icon: 'history', escape: null,
      build: function (close) {
        var act = function (fn) { return function () { close(); fn(); }; };
        var restoreButton = h(doc, 'button', {
          class: 'button primary big', type: 'button', 'data-help': 'restore.offer',
          text: t('restore.button', { song: name }),
          on: { click: act(function () { handlers.choose(first.songId, undefined); }) }
        });
        var parts = [
          h(doc, 'p', { class: 'dialog-text', text: t('restore.body', null, view) }),
          h(doc, 'div', { class: 'restore-card', 'data-help': 'restore.offer' }, [
            ui.icon(doc, 'write', 20),
            h(doc, 'div', { class: 'restore-card-text' }, [
              h(doc, 'span', { class: 'restore-card-name', text: name }),
              h(doc, 'span', { class: 'restore-card-time', text: changed })
            ])
          ]),
          h(doc, 'div', { class: 'dialog-buttons' }, [
            restoreButton,
            h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'restore.discard', text: t('restore.discard'), on: { click: act(handlers.decline) } })
          ])
        ];
        if (offer.older.length) {
          parts.push(h(doc, 'div', { class: 'dialog-heading', 'data-help': 'restore.older', text: t('restore.older') }));
          parts.push(h(doc, 'div', { class: 'copy-list' }, offer.older.map(function (copy) {
            return copyRow(doc, copy, now, { help: 'restore.older', click: act(function () { handlers.choose(copy.songId, copy.seq); }) });
          })));
        }
        parts.push(h(doc, 'p', { class: 'dialog-note', text: t('restore.note') }));
        return parts;
      }
    });
  }

  // Earlier copies of the open song (saving.md 7): the same list, with no
  // start-up wording. copies: from songFiles.earlier().
  function showEarlier(root, title, copies, handlers, now) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t;
    return openDialog(root, {
      name: t('restore.earlier.title', { song: title || t('song') }), cls: 'earlier', icon: 'history',
      escape: function (close) { close(); },
      build: function (close) {
        var act = function (fn) { return function () { close(); fn(); }; };
        return [
          h(doc, 'div', { class: 'copy-list' }, copies.map(function (copy) {
            return copyRow(doc, copy, now, {
              help: 'file.earlier', text: t('restore.open-copy'),
              click: act(function () { handlers.choose(copy.songId, copy.seq); })
            });
          })),
          copies.length ? null : h(doc, 'p', { class: 'dialog-text', text: t('restore.earlier.none') }),
          h(doc, 'p', { class: 'dialog-note', text: t('restore.note') }),
          h(doc, 'div', { class: 'dialog-buttons end' }, [
            h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'file.earlier', text: t('common.close'), on: { click: close } })
          ])
        ];
      }
    });
  }

  // The question asked before another song takes the place of one kept
  // nowhere (saving.md 5, help text R.4). Resolves 'save', 'dont' or
  // 'cancel'; Escape is Cancel.
  function askLeaveUnkept(root, view) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t;
    return new Promise(function (resolve) {
      openDialog(root, {
        name: t('save.leave-unkept', null, view), cls: 'question',
        escape: function (close) { close(); resolve('cancel'); },
        build: function (close) {
          var answer = function (key, choice, primary) {
            return h(doc, 'button', {
              class: 'button' + (primary ? ' primary' : ''), type: 'button', 'data-help': 'save.leave-unkept', text: t(key),
              on: { click: function () { close(); resolve(choice); } }
            });
          };
          return [h(doc, 'div', { class: 'dialog-buttons' }, [
            answer('save.leave-unkept.save', 'save', true),
            answer('save.leave-unkept.dont', 'dont'),
            answer('save.leave-unkept.cancel', 'cancel')
          ])];
        }
      });
    });
  }

  // The question before a new project takes the place of the open one, whose undo history is then cleared
  // (UIX-029; owner's ruling of 12 December 2026). Resolves true to start it, false to stay; Escape stays.
  function askNewProject(root, view) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t;
    return new Promise(function (resolve) {
      openDialog(root, {
        name: t('project.new.ask', null, view), cls: 'question new-project',
        escape: function (close) { close(); resolve(false); },
        build: function (close) {
          var answer = function (key, choice, primary) {
            return h(doc, 'button', {
              class: 'button' + (primary ? ' primary' : ''), type: 'button', 'data-help': 'project.new.ask', 'data-new-project': choice ? 'go' : 'stay', text: t(key, null, view),
              on: { click: function () { close(); resolve(choice); } }
            });
          };
          return [h(doc, 'div', { class: 'dialog-buttons' }, [
            answer('project.new.go', true, true),
            answer('project.new.cancel', false)
          ])];
        }
      });
    });
  }

  // Start completely fresh (D0k, 15 December 2026), Settings' Saving: first the offer to save the project.
  // Resolves 'save', 'dont' or 'cancel'; Escape is Cancel.
  function askFreshSave(root, view) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t;
    return new Promise(function (resolve) {
      openDialog(root, {
        name: t('fresh.save', null, view), cls: 'question fresh-save',
        escape: function (close) { close(); resolve('cancel'); },
        build: function (close) {
          var answer = function (key, choice, primary) {
            return h(doc, 'button', {
              class: 'button' + (primary ? ' primary' : ''), type: 'button', 'data-help': 'fresh.save', 'data-answer': choice, text: t(key, null, view),
              on: { click: function () { close(); resolve(choice); } }
            });
          };
          return [
            h(doc, 'p', { class: 'dialog-text', text: t('fresh.save.body', null, view) }),
            h(doc, 'div', { class: 'dialog-buttons' }, [
              answer('fresh.save.save', 'save', true),
              answer('fresh.save.dont', 'dont'),
              answer('fresh.cancel', 'cancel')
            ])
          ];
        }
      });
    });
  }
  // Then the confirmation, saying in plain words what goes and what stays. Resolves true to wipe, false to
  // stay; Escape stays.
  function askFreshConfirm(root, view) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t;
    return new Promise(function (resolve) {
      openDialog(root, {
        name: t('fresh.confirm', null, view), cls: 'question fresh-confirm',
        escape: function (close) { close(); resolve(false); },
        build: function (close) {
          var answer = function (key, choice, cls) {
            return h(doc, 'button', {
              class: 'button' + (cls ? ' ' + cls : ''), type: 'button', 'data-help': 'fresh.confirm', 'data-answer': choice ? 'wipe' : 'stay', text: t(key, null, view),
              on: { click: function () { close(); resolve(choice); } }
            });
          };
          return [
            h(doc, 'p', { class: 'dialog-text', text: t('fresh.confirm.body', null, view) }),
            h(doc, 'ul', { class: 'dialog-text fresh-list' }, ['songs', 'sounds', 'settings', 'folders', 'offline'].map(function (k) {
              return h(doc, 'li', { text: t('fresh.confirm.' + k, null, view) });
            })),
            h(doc, 'p', { class: 'dialog-note', text: t('fresh.confirm.kept', null, view) }),
            h(doc, 'div', { class: 'dialog-buttons' }, [
              answer('fresh.confirm.go', true, null),
              answer('fresh.cancel', false, 'primary')
            ])
          ];
        }
      });
    });
  }

  // The question before items that notes use are removed from a list (help text BM): o: { title, body, cls }.
  // Resolves 'remove' or 'keep'; Escape is Keep it.
  function askRemove(root, o) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t;
    return new Promise(function (resolve) {
      openDialog(root, {
        name: o.title, cls: 'question' + (o.cls ? ' ' + o.cls : ''),
        escape: function (close) { close(); resolve('keep'); },
        build: function (close) {
          return [
            h(doc, 'p', { class: 'dialog-text', text: o.body }),
            h(doc, 'div', { class: 'dialog-buttons' }, [
              h(doc, 'button', { class: 'button primary', type: 'button', 'data-answer': 'remove', text: t('list.remove.ask.yes'), on: { click: function () { close(); resolve('remove'); } } }),
              h(doc, 'button', { class: 'button', type: 'button', 'data-answer': 'keep', text: t('list.remove.ask.no'), on: { click: function () { close(); resolve('keep'); } } })
            ])
          ];
        }
      });
    });
  }

  // What an import changed (import-export.md 2): the dialog's title and
  // one line per sentence, with OK. Escape is OK too.
  function showImportReport(root, title, lines) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t;
    return openDialog(root, {
      name: title, cls: 'report', icon: null,
      escape: function (close) { close(); },
      build: function (close) {
        return [
          h(doc, 'ul', { class: 'report-lines' }, lines.map(function (line) {
            return h(doc, 'li', { class: 'report-line', text: line });
          })),
          h(doc, 'div', { class: 'dialog-buttons end' }, [
            h(doc, 'button', { class: 'button primary', type: 'button', 'data-help': 'import.report.title', text: t('common.ok'), on: { click: close } })
          ])
        ];
      }
    });
  }

  ui.openDialog = openDialog;
  ui.showImportReport = showImportReport;
  ui.askLeaveUnkept = askLeaveUnkept;
  ui.askNewProject = askNewProject;
  ui.askFreshSave = askFreshSave;
  ui.askFreshConfirm = askFreshConfirm;
  ui.askRemove = askRemove;
  ui.showRestore = showRestore;
  ui.showEarlier = showEarlier;
})();
