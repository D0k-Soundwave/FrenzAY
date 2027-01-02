// SPDX-License-Identifier: GPL-3.0-or-later
// The last start-up file: runs once every start-up file has loaded.
'use strict';
(function () {
  var App = window.App = window.App || {};

  // Keeps the open song on this computer as it is changed
  // (docs/design/saving.md 2): a copy a moment after each change, and at
  // once when the tab is hidden or the page is going, since browsers do not
  // reliably say when a tab closes.
  function keep(store, win, doc) {
    if (!App.platform || !App.platform.ready || !App.ui.createKeeper) return null;
    var io = null;
    var getIO = function () {
      if (!io) io = App.platform.ready().then(function (adapter) { return App.platform.createProjectIO(adapter); });
      return io;
    };
    var quick = function () {
      try { return win.localStorage; } catch { return null; }
    };
    // Handed over only as the page goes (hidden tab, pagehide): never at each
    // edit, which wrote the whole project twice per typed note (saving.md 2).
    // To the page's quick storage at once; the next start keeps it
    // (src/platform/web.js, keepLeaving).
    // And to the database as well, which Chromium keeps where it sometimes
    // loses the quick storage's value (src/platform/web.js, keepLeaving).
    var handOver = function (id, song) {
      var file = App.core.writeProject(song);
      if (!file.ok) return;
      var record = { songId: id, title: song.title || '', time: Date.now(), text: file.text };
      App.platform.keepLeaving(quick(), record);
      App.platform.ready().then(function (adapter) { if (adapter.keepLeavingCopy) adapter.keepLeavingCopy(record); }).then(null, function () { /* the quick storage has it */ });
    };
    var keeper = App.ui.createKeeper(store, {
      io: getIO,
      clock: {
        now: function () { return Date.now(); },
        setTimeout: function (fn, ms) { return win.setTimeout(fn, ms); },
        clearTimeout: function (id) { win.clearTimeout(id); }
      },
      // The open song is held for this tab, so other tabs see it is open
      // here (saving.md 11).
      tabs: {
        hold: function (id) { return App.platform.ready().then(function (a) { return a.holdSong(id); }); },
        drop: function (id) { App.platform.ready().then(function (a) { a.dropSong(id); }); }
      },
      // Handed to the page's quick storage at once as the page goes; the
      // next start keeps it (src/platform/web.js, keepLeaving).
      leave: handOver,
      forget: function (id) {
        App.platform.forgetLeaving(quick(), id);
        App.platform.ready().then(function (adapter) { if (adapter.forgetLeavingCopy) adapter.forgetLeavingCopy(id); }).then(null, function () { /* taken out at the next start */ });
      }
    });
    App.platform.ready().then(function (adapter) { keeper.setPersistent(adapter.appInfo().storagePersistent); });
    // Start completely fresh wipes everything and starts the page again: nothing is kept on the way out.
    var going = function () { if (App.platform.wiping === true) return; keeper.leaving(); keeper.flush(); };
    doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'hidden') going(); });
    win.addEventListener('pagehide', going);
    // The browser's own "Leave site?" only when work could be lost: a copy
    // still to be written, or a song kept nowhere (saving.md 8). Browsers
    // show their own words, never ours.
    win.addEventListener('beforeunload', function (event) {
      if (App.platform.wiping === true || !keeper.atRisk()) return;
      event.preventDefault();
      // For browsers that still look for it.
      event.returnValue = true;
      going();
    });
    keeper.io = getIO;
    return keeper;
  }

  // The Pro keys the user has changed (EDT-023): kept in the browser's
  // settings as the changed ones only. Handed to the key layer, which is
  // put on the window the first time there is anything to change.
  var KEYS_SETTING = 'keyBindings';
  // Settings' Made for (board desktop-32), kept in both places: the quick
  // copy, read at once for new songs, and the database's, the copy that
  // stands at start (App.platform.keptSettings).
  var MADE_FOR = 'madeFor';
  function useKeys(store, root, win, map) {
    var kb = App.ui.keyBindings;
    if (!kb) return;
    kb.use(map);
    kb.install(win, root, { isPro: function () { return store.state.view === 'pro'; } });
  }
  // At start-up: nothing is loaded unless some key has been changed.
  function loadKeys(store, root, win) {
    return App.platform.ready().then(function (adapter) { return adapter.getSetting(KEYS_SETTING); }).then(function (map) {
      if (!map || typeof map !== 'object' || !Object.keys(map).length) return null;
      return App.load('keybindings').then(function () { useKeys(store, root, win, map); });
    }).then(null, function () { /* the keys stay as designed */ });
  }

  // Whole songs (docs/design/saving.md 5 to 7): what the File menu, the save
  // panel and the keys do, and "Restore your work" at start.
  function songs(store, keeper, win) {
    var root = null;
    // The dialogs load on first use (NFR-008): each question waits for them.
    var dialogs = function () { return App.load('dialogs'); };
    // The Export dialog's "Hear the PT3 version": the file as written, played
    // from the top by the transport (as Convert's Chip view plays its copy).
    var hearFile = function (song) {
      var transport = App.ui.app && App.ui.app.transport;
      if (transport && transport.playTrial) transport.playTrial(song);
    };
    // A sounds file opened goes to My sounds (import-export.md 12.1): the
    // frame takes it, once it is drawn.
    var soundsTaker = null;
    var files = App.ui.createSongFiles(store, keeper, {
      adapter: App.platform.ready, io: keeper.io, root: function () { return root; },
      sounds: function (file) { return soundsTaker ? soundsTaker(file) : null; },
      // Asked before another song takes the place of one kept nowhere.
      ask: function () { return dialogs().then(function () { return App.ui.askLeaveUnkept(root, store.state.view); }); },
      // Asked before a new project takes the place of this one, when its undo history would be lost (UIX-029).
      confirmNew: function () { return dialogs().then(function () { return App.ui.askNewProject(root, store.state.view); }); }
    });
    // Clears the status line after a song is opened; a song that did not
    // open has said why there, and that stays.
    var done = function (result) { if (!result || result.ok) store.set({ notice: '' }); };
    // Export (import-export.md 3). The choice of the last export is kept in
    // the browser's settings, so it is there at the next visit too.
    var EXPORT_SETTING = 'exportChoice';
    var savedExport = function () {
      return App.platform.ready().then(function (adapter) { return adapter.getSetting(EXPORT_SETTING); })
        .then(function (value) { return value || null; }, function () { return null; });
    };
    // The times through the loop and the fade of a WAV (EXP-014): the last
    // typed, in the Export dialog or on the Share stage, kept at once and used
    // by both, so a number typed in one is there in the other.
    var WAV_LOOP_SETTING = 'wavLoop';
    var savedWavLoop = function () {
      return App.platform.ready().then(function (adapter) { return adapter.getSetting(WAV_LOOP_SETTING); })
        .then(function (value) { return value || null; }, function () { return null; });
    };
    var keepWavLoop = function (w) {
      // The Share stage, if it has been opened, follows at once.
      if (App.ui.shareModel) App.ui.shareModel.useWav({ times: w.times, fade: w.fade });
      App.platform.ready().then(function (adapter) { return adapter.setSetting(WAV_LOOP_SETTING, { times: w.times, fade: w.fade }); }).then(null, function () { /* kept for this visit only */ });
    };
    var withWavLoop = function (choice, saved) {
      var model = App.ui.exportModel;
      if (!saved) return choice;
      return model.setWav(model.cleanChoice(choice || model.defaultChoice()), { times: saved.times, fade: saved.fade });
    };
    // Resolves true once the Start files have loaded; says why if not.
    var loadStart = function () {
      return App.load('start').then(function () { return true; }, function (e) {
        store.set({ notice: App.ui.t('start.failed', { reason: e.message }, store.state.view) });
        return false;
      });
    };
    // Settings > Files (import-export.md 3.1): the song form and the files
    // ticked for each machine, for all work. Handed to the export's
    // workings before each export, so every export, Ctrl+E and the Share
    // stage use it.
    var FILES_SETTING = 'filesSetting';
    var useFilesSetting = function () {
      return App.platform.ready().then(function (adapter) { return adapter.getSetting(FILES_SETTING); })
        .then(function (value) { return value || null; }, function () { return null; })
        .then(function (value) { App.ui.exportModel.useFilesSetting(value); });
    };
    // Resolves true once the Export files have loaded; says why if not.
    // group: 'share' for the Share stage's Save buttons, which leave the
    // game build's files to the Export dialog.
    var loadExport = function (group) {
      return App.load(group || 'export').then(useFilesSetting).then(function () { return true; }, function (e) {
        store.set({ notice: App.ui.t('export.load-failed', { reason: e.message }, store.state.view) });
        return false;
      });
    };
    // What Save as last wrote for each song this visit (import-export.md
    // 12.2 point 2): Save writes the same set again.
    var lastSets = {};
    // Writes the files chosen (import-export.md 12.2). how: 'as' from Save
    // as and the Export stage (the choice is remembered for the next Save
    // as, and for this song's Save); 'again' from Save; 'share' from the
    // Share stage's cards (nothing remembered). The project file alone goes
    // by the project's own route: back into its own file when it has one
    // and this is Save, else the save dialog, else a download (saving.md
    // 6). A set with the project file and others: on Save, the project back
    // into its own file where it has one and the others as before; on Save
    // as, all of them together. Afterwards the indicator says what was
    // kept: Saved, or saved.partial when no project file was written.
    // A .tap or a WAV saved from Save as or the Export stage, told to the
    // store for the lessons (lessons.md section 8).
    var signalSaved = function (wrote, choice) {
      var patch = {};
      if (wrote.indexOf('tap') !== -1) patch.exportTapSaved = store.state.exportTapSaved + 1;
      if (wrote.indexOf('wav') !== -1) {
        var last = store.state.wavSaved;
        patch.wavSaved = { count: (last ? last.count : 0) + 1, times: choice && choice.wav && choice.wav.times ? choice.wav.times : 1 };
      }
      if (Object.keys(patch).length) store.set(patch);
    };
    var saveChosen = function (song, choice, how) {
      var model = App.ui.exportModel;
      var kept = model.cleanChoice(choice);
      var view = store.state.view;
      var wrote = model.forSong(model.forView(kept, view), song).files;
      var songId = keeper.info().songId;
      if (how !== 'share') lastSets[songId] = kept;
      var hasProject = wrote.indexOf('project') !== -1;
      var others = wrote.filter(function (id) { return id !== 'project'; });
      var named = song !== store.state.song ? song : undefined;
      if (hasProject && !others.length) {
        if (how !== 'share') App.platform.ready().then(function (adapter) { adapter.setSetting(EXPORT_SETTING, kept); });
        return how === 'again' ? files.save(named) : files.saveAs(named);
      }
      var inPlace = how === 'again' && hasProject && keeper.info().file && keeper.info().file.handle;
      var since = store.revision();
      var rest = inPlace ? model.cleanChoice(Object.assign({}, kept, { files: kept.files.filter(function (id) { return id !== 'project'; }) })) : kept;
      var first = inPlace ? files.save(named) : Promise.resolve(null);
      return first.then(function () {
        return exportNow(song, rest, how === 'as');
      }).then(function (r) {
        if (r && r.ok) {
          if (hasProject && !inPlace) keeper.saved({ name: model.fileName(song, 'project', App.ui.t('song')), handle: null, how: 'download' }, since);
          else if (!hasProject) keeper.savedOthers(others);
          // The lessons' save signals (lessons.md section 8): Share counts its own.
          if (how !== 'share') signalSaved(wrote, rest);
        }
        return r;
      });
    };
    // remember: false for a save from the Share stage, which leaves the
    // Save as dialog's last choice as it was.
    var exportNow = function (song, choice, remember) {
      var model = App.ui.exportModel;
      var kept = model.cleanChoice(choice);
      return App.platform.ready().then(function (adapter) {
        if (remember !== false) adapter.setSetting(EXPORT_SETTING, kept);
        return model.run(song, kept, {
          untitled: App.ui.t('song'), view: store.state.view, adapter: adapter,
          // Mute and solo change what is heard, so the WAV and the stems
          // follow every one: per part (the Arrange stage), the Pro mixer's
          // channels, noise and buzz, and the virtual channel's track.
          listen: store.state.partListening,
          mask: App.ui.mixerModel.maskFor(store.state.listening),
          virtual: store.state.virtualListening === 'mute' ? false : store.state.virtualListening === 'solo' ? 'only' : undefined,
          tell: function (text) { store.set({ notice: text, noticeAction: null }); },
          // Two screen refreshes: the first draws the sentence, the
          // second comes after it is on screen. A page that is not painting
          // (a hidden tab, a busy compositor) gives none, so the work starts
          // anyway after 100 ms, the limit for a response to feel instant
          // [P: Nielsen, response-time limits, 0.1 s].
          pause: function () {
            return new Promise(function (resolve) {
              win.setTimeout(resolve, 100);
              win.requestAnimationFrame(function () { win.requestAnimationFrame(function () { resolve(); }); });
            });
          }
        });
      });
    };
    var choose = function (offer) {
      return function (songId, seq) {
        (offer ? files.restoreFromOffer(offer, songId, seq) : files.restore(songId, seq)).then(done);
      };
    };
    // Settings (board desktop-32): loaded the first time; every change is
    // kept at once, and Made for is kept in the quick settings too, so the
    // first new song of the next visit is made for it.
    var MY_SOUNDS = { choice: 'my-sounds-store', list: 'my-sounds' };
    // The options the Settings pages are made from (the dialog, and the phone's pages): what is kept and how a change is kept.
    var settingsOptions = function () {
      var keepChoice = null, keysNow = {};
      return App.load('settings').then(function () {
        return App.platform.ready().then(function (adapter) {
          return Promise.all([adapter.getSetting(FILES_SETTING), adapter.getSetting(MY_SOUNDS.choice), adapter.getSetting(MY_SOUNDS.list), adapter.getSetting(KEYS_SETTING)]);
        }).then(function (v) {
          keysNow = v[3] && typeof v[3] === 'object' ? v[3] : {};
          // Sounds kept before the question was asked were kept here.
          keepChoice = v[1] === 'yes' || v[1] === 'no' ? v[1] : (Array.isArray(v[2]) && v[2].length ? 'yes' : null);
          return v[0] || null;
        }, function () { return null; });
      }).then(function (value) {
        return {
          value: value,
          // Saving: My sounds kept in this browser or only for this visit
          // (my-sounds.md 2). The Sounds stage, once open, keeps or clears
          // its list at once; else the next visit's Sounds stage clears it.
          mySounds: { value: keepChoice, change: function (choice) {
            if (App.ui.mySoundsKeep) { App.ui.mySoundsKeep(choice); return; }
            App.platform.ready().then(function (adapter) { return adapter.setSetting(MY_SOUNDS.choice, choice); }).then(null, function () { /* kept for this visit only */ });
          } },
          // Look: the colours, applied at once; the store's subscriber keeps it.
          theme: { value: store.state.theme, change: function (id) { store.set({ theme: id }); } },
          // Keyboard: the changed Pro keys, in force at once.
          keys: { value: keysNow, change: function (map) {
            useKeys(store, root, win, map);
            App.platform.ready().then(function (adapter) { return adapter.setSetting(KEYS_SETTING, map); }).then(null, function () { /* kept for this visit only */ });
          } },
          // Note names and Numbers in (board desktop-208; moved from the View menu).
          noteNames: { value: store.state.noteNames, change: function (v) { store.set({ noteNames: v }); } },
          radix: { value: store.state.radix, change: function (v) { store.set({ radix: v }); } },
          envPeriod: { value: store.state.envPeriod, change: function (v) { store.set({ envPeriod: v }); } },
          // Look: the time each view shows first, and how strong background items are (UIX-030).
          time: { value: store.state.timeDefault, change: function (v) { store.set({ timeDefault: v }); } },
          background: { value: store.state.backgroundLevel, change: function (v) { store.set({ backgroundLevel: v }); } },
          // Look: Reset panel sizes, for this kind of screen (layout.md section 5).
          panelSizes: { reset: function () { var a = App.ui.app; return a && a.frame && a.frame.resetSizes ? a.frame.resetSizes() : false; } },
          // Look: how long hover help waits before it opens (D0k, 20 December 2026).
          hoverWait: { value: store.state.hoverWait, change: function (v) { store.set({ hoverWait: v }); } },
          // Help: Hover help, Card and the hover text size (UIX-016, board desktop-204); the size is shown in Look too.
          hover: {
            mode: store.state.hoverMode, card: store.state.hoverCard, size: store.state.hoverSize,
            change: function (patch) { store.set(patch); }
          },
          // Look: Text size (UIX-043), in force at once over the whole app, no Apply.
          textSize: { value: store.state.textSize, change: function (v) { store.set({ textSize: v }); } },
          // Files: the biggest tune that fits a game, a guide for the Fits in my game meter (UIX-035).
          game: { value: store.state.gameKb, change: function (v) { store.set({ gameKb: v }); } },
          // Look: Hear things as I place and change them (interaction.md 1.9).
          hear: { value: store.state.hearAsYouGo !== false, change: function (on) { store.set({ hearAsYouGo: on }); } },
          // Keyboard and MIDI: Use a MIDI keyboard (EDT-007); turning it on asks the browser once.
          midi: { value: store.state.useMidi === true, change: function (on) { store.set({ useMidi: on }); App.ui.interact.askMidi(store, window); } },
          // Saving: Start completely fresh.
          fresh: startFresh,
          // Look: How you like to work, the first-start choice again (UIX-026).
          workWay: { value: App.ui.workWays.wayOf(store.state), change: function (way) { App.ui.useWay(store, way); } },
          // Look: Remember my choice on the front page (UIX-046), the tick the front page has too.
          front: { value: store.state.frontRemember === true, change: function (on) { store.set({ frontRemember: on }); } },
          change: function (next) {
            var quick = App.platform.quick ? App.platform.quick() : null;
            if (quick) quick.set(MADE_FOR, next.madeFor);
            App.platform.ready().then(function (adapter) {
              adapter.setSetting(FILES_SETTING, next);
              adapter.setSetting(MADE_FOR, next.madeFor);
              // The Export dialog follows the new Files to export until the
              // user ticks their own again.
              return adapter.getSetting(EXPORT_SETTING).then(function (c) {
                if (c && c.own !== false) { c.own = false; return adapter.setSetting(EXPORT_SETTING, c); }
                return null;
              });
            }).then(null, function () { /* nothing kept: the change lasts for this visit */ });
            if (App.ui.exportModel) App.ui.exportModel.useFilesSetting(next);
          }
        };
      }, function (e) {
        store.set({ notice: App.ui.t('export.load-failed', { reason: e.message }, store.state.view) });
        return null;
      });
    };
    // Start completely fresh (D0k, 15 December 2026; Settings, Saving): first the offer to save the project
    // (Save the project opens Save as with the project file ticked, and the wipe is asked once it is saved),
    // then the confirmation in plain words, then everything the app keeps in this browser is wiped
    // (App.platform.wipe) and the app starts again, at its own address, as on a first visit.
    var wipeAndStart = function () {
      App.platform.wiping = true;
      var transport = App.ui.app && App.ui.app.transport;
      try { if (transport) transport.stop(); } catch { /* the page is going */ }
      var env = { setTimeout: function (fn, ms) { return win.setTimeout(fn, ms); }, location: win.location };
      ['indexedDB', 'localStorage', 'sessionStorage', 'caches'].forEach(function (k) { try { env[k] = win[k]; } catch { /* refused: nothing kept there */ } });
      try { env.serviceWorker = win.navigator.serviceWorker; } catch { /* none */ }
      return App.platform.wipe(env).then(function () {
        var loc = win.location;
        var home = App.platform.shareLink && App.platform.shareLink.baseAddress ? App.platform.shareLink.baseAddress(loc) : String(loc.href).split('#')[0];
        loc.replace(home);
        return true;
      });
    };
    var confirmFresh = function () {
      return App.ui.askFreshConfirm(root, store.state.view).then(function (yes) { return yes ? wipeAndStart() : false; });
    };
    var startFresh = function () {
      return dialogs().then(function () { return App.ui.askFreshSave(root, store.state.view); }).then(function (choice) {
        if (choice === 'dont') return confirmFresh();
        if (choice === 'save') commands.saveAs({ project: true, then: function (r) { if (r && r.ok) confirmFresh(); } });
        return false;
      });
    };
    var settingsOpen = function () {
      return settingsOptions().then(function (options) { if (options) App.ui.showSettings(root, options); });
    };
    // Command search (UIX-006): Ctrl+K, the top bar's search and Find
    // anything. Pro opens the box of the board; Simple the plainer Find.
    // What was run last is kept on this device.
    var palette = function () {
      var bar = commands.menuBar ? commands.menuBar() : Promise.resolve(null);
      return Promise.all([App.load('palette'), bar]).then(function (loaded) {
        var menus = loaded[1];
        var quick = App.platform && App.platform.quick ? App.platform.quick() : null;
        var model = App.ui.paletteModel;
        var recent = model.cleanRecent(quick ? quick.get(App.ui.PALETTE_RECENT) : null);
        var list = App.ui.paletteEntries(store, commands, root, menus);
        var remember = function (id) { recent = model.remember(recent, id); if (quick) quick.set(App.ui.PALETTE_RECENT, recent); };
        if (store.state.view === 'simple') {
          return App.ui.showFind(root, { items: list.map(function (e) { return { label: e.label, words: e.words, stage: e.stage, keys: e.keys, run: function () { remember(e.id); e.run(); } }; }) });
        }
        return App.ui.showPalette(root, { entries: list, recent: recent, remember: remember });
      }, function (e) {
        store.set({ notice: App.ui.t('export.load-failed', { reason: e.message }, store.state.view) });
      });
    };
    // The phone's Find anything page: the same commands and the same recent list as the box, without the box.
    var findData = function () {
      var bar = commands.menuBar ? commands.menuBar() : Promise.resolve(null);
      return Promise.all([App.load('palette'), bar]).then(function (loaded) {
        var quick = App.platform && App.platform.quick ? App.platform.quick() : null;
        var model = App.ui.paletteModel;
        var recent = model.cleanRecent(quick ? quick.get(App.ui.PALETTE_RECENT) : null);
        var list = App.ui.paletteEntries(store, commands, root, loaded[1]);
        return { entries: list, recent: recent, remember: function (id) { recent = model.remember(recent, id); if (quick) quick.set(App.ui.PALETTE_RECENT, recent); } };
      });
    };
    var importReported = function (result) {
      if (!result || !result.ok || !result.report || !result.report.length) return result;
      return dialogs().then(function () { App.ui.showImportReport(root, result.title, result.report); return result; }, function () { return result; });
    };
    var commands = {
      settings: function () { return settingsOpen(); },
      settingsOptions: settingsOptions,
      findData: findData,
      // About (LIC-004): the licence texts and notices load the first time.
      about: function () {
        return App.load('about').then(function () { App.ui.showAbout(root); }, function (e) {
          store.set({ notice: App.ui.t('about.failed', { reason: e && e.message ? e.message : String(e) }, store.state.view) });
        });
      },
      palette: palette,
      history: function () {
        return App.load('palette').then(function () { App.ui.openHistory(root, store); });
      },
      // A new song in Simple view begins at the Start screen (slice 8).
      newSong: function () {
        return files.newSong().then(function (r) {
          if (store.state.view === 'simple') store.set({ start: true, stage: 'write' });
          return r;
        });
      },
      // The style starters, the example songs and the demo song load their
      // files the first time (NFR-008). Each opens in place of the song
      // open, which stays under "Carry on".
      // Start with a style opens its tune; Start empty (finish list row 9) the same sounds, beat and tempo with
      // no tune written.
      // A starter tune may use moves or the scene's features: their code loads first (core.loadFeatureCode).
      startStyle: function (id) {
        return loadStart().then(function (ok) {
          if (!ok) return null;
          var song = App.ui.startModel.buildStarterSong(id);
          return App.core.loadFeatureCode(song).then(function () { return files.startSong(song); });
        }).then(function () { store.set({ start: false, stage: 'write' }); });
      },
      startEmpty: function (id) {
        return loadStart().then(function (ok) {
          if (!ok) return null;
          var song = App.ui.startModel.buildStarterSong(id, { empty: true });
          return App.core.loadFeatureCode(song).then(function () { return files.startSong(song); });
        }).then(function () { store.set({ start: false, stage: 'write' }); });
      },
      // Start from what it is for (UIX-033): a starter by purpose, with its length, loop, tempo and profile.
      startPurpose: function (id) {
        return loadStart().then(function (ok) {
          if (!ok) return null;
          var song = App.ui.startModel.buildPurposeSong(id);
          return App.core.loadFeatureCode(song).then(function () { return files.startSong(song); });
        }).then(function () { store.set({ start: false, stage: 'write' }); });
      },
      // Write in guitar tab: a tab song, opened in Pro on Write, in Tab.
      startTab: function () {
        return loadStart().then(function (ok) {
          return ok ? files.startSong(App.ui.startModel.buildTabSong()) : null;
        }).then(function (r) {
          if (r !== null) store.set({ start: false, view: 'pro', stage: 'write', displayMode: 'tab' });
        });
      },
      openExample: function (id) {
        return loadStart().then(function (ok) {
          if (!ok) return null;
          var def = App.presets.songs.examples.filter(function (s) { return s.id === id; })[0];
          return files.startSong(App.ui.startModel.buildSong(def)).then(function (r) { if (r !== null) store.set({ notes: { id: def.id, title: store.state.song.title, hidden: false } }); });
        }).then(function () { store.set({ start: false, stage: 'write' }); });
      },
      loadDemo: function () {
        // Pressing Play on the Start screen opens the demo and stays there.
        store.state.startHold = store.state.start;
        return loadStart().then(function (ok) {
          return ok ? files.startSong(App.ui.startModel.buildSong(App.presets.songs.demo)).then(function (r) { if (r !== null) store.set({ notes: { id: 'demo', title: store.state.song.title, hidden: false } }); }) : null;
        }).then(function () { store.state.startHold = false; }, function (e) { store.state.startHold = false; throw e; });
      },
      // A lesson's own song, in place of the song open (lessons.md section
      // 2): the open song stays kept and in Recent, and the lesson's song is
      // kept at once, so Carry on can open it again. Resolves null when the
      // person stays with the open song.
      startLessonSong: function (song) {
        return loadStart().then(function (ok) {
          return ok ? files.startSong(song, { unsaved: true, keepNow: true }) : null;
        });
      },
      // A lesson's song as it was left, by its id. Resolves { ok } or null.
      openLessonSong: function (songId) { return files.openRecent(songId).then(function (r) { done(r); return r; }); },
      // The open song's id, kept with a lesson's progress.
      songId: function () { return keeper.info().songId; },
      // File, Open… (import-export.md 12.1): one command for every file the
      // app reads, from the File menu, Ctrl+O, the Start screen's cards and
      // Simple's buttons; what changed is shown once, if there is anything to say.
      open: function () { return files.open().then(importReported); },
      fileImport: function () { return commands.open(); },
      // A file dropped on the window, or one the desktop opened in the
      // installed web app: brought in as File, Import brings in the file it
      // is given, already read, with what changed said once.
      // file: { name, bytes, handle }.
      bringInGiven: function (file) {
        return files.openLaunched(file).then(importReported);
      },
      // File, Save as… (import-export.md 12.2): the Export dialog with the
      // Project file tile first; the dialog, its writers, wording and styles
      // load the first time. It opens with the last Save as's choice (on
      // first use only the Project file); a dialog closed without saving
      // keeps nothing.
      // options: { target } to open on that machine, as the Share stage's
      // More formats does for the machine the song is made for; { project:
      // true } with the Project file ticked (the saved.partial indicator);
      // { choice } to open on that choice (Save, when a type cannot hold the song).
      saveAs: function (options) {
        return Promise.all([loadExport(), savedExport(), savedWavLoop()]).then(function (got) {
          if (!got[0]) return;
          var model = App.ui.exportModel;
          var choice = options && options.choice ? options.choice
            : options && options.target ? model.forTarget(model.cleanChoice(got[1] || model.defaultChoice()), options.target) : got[1];
          // The dialog opens on the setting's files while the user has not
          // chosen their own.
          if (choice) {
            choice = model.cleanChoice(choice);
            if (choice.own === false) choice = model.forTarget(choice, choice.target);
          }
          choice = withWavLoop(choice, got[2]);
          if (options && options.project) choice = model.toggleFile(model.cleanChoice(choice || model.defaultChoice()), 'project', true);
          // One Save as at a time: Ctrl+S and Ctrl+Shift+S pressed together
          // on a song never saved both ask for it, and the second finds the
          // first already open.
          if (root.ownerDocument.querySelector('.dialog.export')) return;
          App.ui.showExport(root, {
            song: store.state.song, view: store.state.view, untitled: App.ui.t('song'), choice: choice, wavLoop: keepWavLoop,
            go: function (song, picked) {
              return saveChosen(song, picked, 'as').then(function (r) {
                if (options && typeof options.then === 'function') options.then(r);
                return r;
              });
            },
            hear: hearFile
          });
        });
      },
      // The indicator in its saved.partial state: Save as with the Project file ticked.
      saveAsProject: function () { return commands.saveAs({ project: true }); },
      fileExport: function (options) { return commands.saveAs(options); },
      // The Pro Export stage: the dialog's contents drawn into the stage's
      // own panel, with the same choice and the same export.
      // options.choice: a choice to start from (the phone's More formats ticks files, then Save as takes them).
      exportInto: function (host, options) {
        return Promise.all([loadExport(), savedExport(), savedWavLoop()]).then(function (got) {
          if (!got[0]) return null;
          var model = App.ui.exportModel;
          var choice = options && options.choice ? options.choice : got[1];
          if (choice) {
            choice = model.cleanChoice(choice);
            if (choice.own === false) choice = model.forTarget(choice, choice.target);
          }
          choice = withWavLoop(choice, got[2]);
          return App.ui.showExport(root, {
            into: host, song: store.state.song, view: store.state.view, untitled: App.ui.t('song'), choice: choice, wavLoop: keepWavLoop,
            go: function (song, picked) { return saveChosen(song, picked, 'as'); },
            hear: hearFile
          });
        });
      },
      // File, Print score... (Ctrl+P): the notation group loads the first
      // time; a song with no notes prints nothing.
      print: function () {
        return App.load('notation').then(function () {
          return App.ui.printModel.songHasNotes(store.state.song) ? App.ui.print.run(root.ownerDocument, store) : null;
        }, function (e) {
          store.set({ notice: App.ui.t('notation.load-failed', { reason: e && e.message ? e.message : String(e) }) });
        });
      },

      // The Share stage's Save buttons (simple-build-plan.md slice 2): one
      // file, the .tap or a WAV, for the machine the song is made for.
      share: function (id) {
        return loadExport('share').then(function (ok) {
          if (!ok) return null;
          var song = store.state.song;
          return saveChosen(song, App.ui.shareModel.choiceFor(id, song), 'share').then(function (r) {
            if (id === 'tap' && r && r.ok) store.set({ spectrumSaved: store.state.spectrumSaved + 1 });
            return r;
          });
        });
      },
      // File, Save (Ctrl+S, import-export.md 12.2 point 2): what Save as
      // last wrote for this song, again. A song never saved opens Save as;
      // one opened from or saved to a project file, with no Save as since,
      // saves that file again. While a type of the set cannot hold the
      // song, Save as opens on the set and says why (point 4).
      save: function () {
        var set = lastSets[keeper.info().songId];
        if (!set) return keeper.info().file ? files.save() : commands.saveAs();
        return Promise.all([loadExport(), savedWavLoop()]).then(function (got) {
          if (!got[0]) return null;
          var model = App.ui.exportModel;
          var song = store.state.song;
          var choice = withWavLoop(set, got[1]);
          if (model.cannotHold(choice, song, store.state.view).length) return commands.saveAs({ choice: choice });
          return saveChosen(song, choice, 'again');
        });
      },
      earlier: function () {
        return files.earlier().then(function (copies) {
          return dialogs().then(function () { App.ui.showEarlier(root, store.state.song.title, copies, { choose: choose(null) }, Date.now()); });
        });
      },
      // The earlier copies of the open song, newest first, and the choice of one (the phone's Earlier copies page).
      earlierCopies: function () { return files.earlier(); },
      chooseCopy: function (songId, seq) { return choose(null)(songId, seq); },
      // A song read from a shared link (UIX-032) takes the open song's place, which stays under Carry on.
      openShared: function (song) {
        return App.core.loadFeatureCode(song).then(function () { return files.startSong(song, { unsaved: true }); }).then(function (r) {
          if (r !== null) store.set({ start: false, stage: 'write' });
          return r;
        });
      },
      recent: function () { return files.recent(); },
      openRecent: function (songId) { return files.openRecent(songId).then(done); },
      // Open recent's files (import-export.md 12.1 point 4), opened as File,
      // Open opens them, with what changed said once.
      recentFiles: function () { return files.recentFiles(); },
      openRecentFile: function (id) { return files.openRecentFile(id).then(importReported); },
      backup: function () { return files.backup(); },
      file: function () { return keeper.info().file; }
    };
    // Once the frame is drawn: offer back any song left with changes.
    // The address carries a song after the # (UIX-032): the page a shared link opens. The song is read on this
    // computer; the song the user had open stays kept under Carry on. Resolves true when the page is shown.
    var fromAddress = function () {
      var link = String(window.location.href);
      var loc = window.location;
      var cleared = function () { try { window.history.replaceState(null, '', App.platform.shareLink.baseAddress(loc)); } catch { /* the address stays */ } };
      return Promise.all([App.platform.shareLink.read(loc.hash), App.load('share')]).then(function (got) {
        var read = got[0];
        if (!read.ok) { store.set({ notice: read.wording ? App.ui.t(read.wording) : App.ui.t('link.shared.failed', { reason: read.error }) }); cleared(); return false; }
        return Promise.all([App.load('sharedPage'), commands.openShared(read.song)]).then(function () {
          var page = App.ui.showSharedPage(root, store, {
            link: link,
            save: function () { commands.saveAs({ project: true }); },
            close: function () { page.close(); cleared(); }
          });
          return true;
        });
      }).then(null, function () { return false; });
    };
    var offerAtStart = function (appRoot) {
      root = appRoot;
      if (App.platform.shareLink && App.platform.shareLink.packedIn(window.location.hash)) return fromAddress();
      return files.startOffer().then(function (offer) {
        if (!offer) return false;
        store.set({ notice: App.ui.t('status.hint.restore') });
        // Restore your work is on screen before the app says it is ready.
        return dialogs().then(function () { App.ui.showRestore(root, offer, {
          choose: choose(offer),
          decline: function () { files.declineStart(offer).then(done); }
        }, Date.now(), store.state.view); return true; });
      }).then(null, function () { return false; /* nothing kept to offer: start as new */ });
    };
    // The first screen of Simple view (simple-mode.md 6): the Start screen,
    // and on the very first open, with no song kept before, the demo song
    // loaded and ready to play. Nothing is done while a restore is offered.
    var firstOpen = function (offered) {
      if (offered || store.state.view !== 'simple') return Promise.resolve();
      return files.recent().then(function (list) { return list; }, function () { return []; }).then(function (list) {
        store.set({ start: true });
        return list.length === 0 && store.revision() === 0 ? commands.loadDemo().then(function () { store.set({ start: true, notes: null }); }) : null;
      });
    };
    // Straight to the tracker (UIX-046): the song last worked on, where nothing is open yet; an empty song when none is kept.
    var lastSong = function () {
      if (store.revision() !== 0) return Promise.resolve(null);
      return files.recent().then(function (list) {
        return list && list.length ? commands.openRecent(list[0].songId) : null;
      }, function () { return null; });
    };
    return { files: files, commands: commands, offerAtStart: offerAtStart, firstOpen: firstOpen, lastSong: lastSong, takeSounds: function (fn) { soundsTaker = fn; } };
  }

  // Ctrl+O opens, Ctrl+S saves, Ctrl+Shift+S saves as and Ctrl+P prints
  // the score, wherever the
  // focus is, so that the browser's own "open file" and "save page" never
  // appear (saving.md 5; measured in the key check). Taken before anything
  // else on the page sees them; while a dialog is open they do nothing.
  function fileKeys(win, root, commands) {
    win.addEventListener('keydown', function (event) {
      if (!event.ctrlKey || event.altKey || event.metaKey) return;
      var code = event.code;
      var run = null;
      if (code === 'KeyO' && !event.shiftKey) run = commands.open;
      else if (code === 'KeyP' && !event.shiftKey) run = commands.print;
      else if (code === 'KeyS') run = event.shiftKey ? commands.saveAs : commands.save;
      else if (code === 'Comma' && !event.shiftKey) run = commands.settings;
      else if (code === 'KeyK' && !event.shiftKey) run = commands.palette;
      else if (code === 'KeyH' && event.shiftKey) run = commands.history;
      if (!run) return;
      event.preventDefault();
      if (event.repeat || root.querySelector('.dialog-backdrop')) return;
      run();
    }, true);
  }

  // A file dropped anywhere on the window is opened as File, Open opens
  // it, and is never left to the browser (import-export.md 12.1):
  // from a folder on Windows the browser hands a file it cannot show to the
  // system, which asks what to open it with. A link or text dragged onto
  // the window is kept from the browser too, so the page is never left,
  // except into a text box, where it is typed as usual. While a dialog is
  // open a dropped file is kept, nothing comes in and the status line says
  // to close it first (drop.busy). Only the first of several files comes
  // in, and the status line says the others were left (drop.rest). A file
  // dropped on My sounds brings its sounds there, not a song. While a file
  // is dragged over the window an amber outline goes round it, or round My
  // sounds when over it (drop.hint, drop.hint.sounds; the drop rulings of 5 December 2026, 1 to 4).
  // commands: { bringInGiven(file) }, or null (nothing comes in).
  // frame: { overMySounds(x, y), soundsGiven(file) }, or null.
  function fileDrops(win, root, store, commands, frame) {
    var doc = root.ownerDocument;
    var hint = null;
    var hintText = null;
    // My sounds under the drag: where the event's target is, else under its point.
    var mineArea = function (event) {
      var t = event.target && event.target.nodeType === 1 ? event.target : null;
      var own = t && t.closest ? t.closest('[data-mine="true"]') : null;
      if (own) return own;
      if (!frame || !frame.overMySounds || !frame.overMySounds(event.clientX, event.clientY)) return null;
      var el = doc.elementFromPoint(event.clientX, event.clientY);
      return el && el.closest ? el.closest('[data-mine="true"]') : null;
    };
    var showHint = function (event) {
      if (!hint) {
        hintText = doc.createElement('span');
        hintText.className = 'drop-hint-text';
        hint = doc.createElement('div');
        hint.className = 'drop-hint';
        hint.setAttribute('aria-hidden', 'true');
        hint.appendChild(hintText);
      }
      if (!hint.parentNode) root.appendChild(hint);
      var mine = mineArea(event);
      var b = mine ? mine.getBoundingClientRect() : null;
      // Window places are divided by the scale the app is drawn at (Text size, layout.md 1.5): the hint is inside it.
      var z = App.ui.zoomOf ? App.ui.zoomOf(hint) : 1;
      hint.style.left = b ? (b.left / z) + 'px' : '0';
      hint.style.top = b ? (b.top / z) + 'px' : '0';
      hint.style.width = b ? (b.width / z) + 'px' : 'var(--win-w)';
      hint.style.height = b ? (b.height / z) + 'px' : 'var(--win-h)';
      var words = App.ui.t(mine ? 'drop.hint.sounds' : 'drop.hint', null, store.state.view);
      if (hintText.textContent !== words) hintText.textContent = words;
    };
    var hideHint = function () { if (hint && hint.parentNode) hint.parentNode.removeChild(hint); };
    var hasFiles = function (dt) {
      var types = (dt && dt.types) || [];
      for (var i = 0; i < types.length; i++) if (types[i] === 'Files') return true;
      return !!(dt && dt.files && dt.files.length);
    };
    var TYPED = /^(text|search|url|email|tel|number|password)$/;
    var typedInto = function (target) {
      var el = target && target.nodeType === 1 ? target : target && target.parentElement;
      var box = el && el.closest ? el.closest('input, textarea, [contenteditable]') : null;
      if (!box) return false;
      if (box.tagName === 'INPUT') return TYPED.test(String(box.type || 'text').toLowerCase());
      return box.tagName === 'TEXTAREA' || box.getAttribute('contenteditable') !== 'false';
    };
    // true when the page keeps the drag from the browser
    var keep = function (event) {
      var files = hasFiles(event.dataTransfer);
      if (!files && typedInto(event.target)) return false;
      event.preventDefault();
      return files;
    };
    var bytesOf = function (file) {
      if (typeof file.arrayBuffer === 'function') return file.arrayBuffer().then(function (b) { return new Uint8Array(b); });
      return new Promise(function (resolve, reject) {
        var reader = new win.FileReader();
        reader.onload = function () { resolve(new Uint8Array(reader.result)); };
        reader.onerror = function () { reject(reader.error); };
        reader.readAsArrayBuffer(file);
      });
    };
    // Where the browser gives the dropped file's own handle, a project file
    // dropped saves back to itself, as one chosen in File, Open does. It
    // is asked for while the drop is under way, or never given.
    var handleOf = function (dt) {
      var item = dt.items && dt.items[0];
      if (!item || typeof item.getAsFileSystemHandle !== 'function') return Promise.resolve(null);
      var asked;
      try { asked = item.getAsFileSystemHandle(); } catch { return Promise.resolve(null); }
      return Promise.resolve(asked).then(function (h) { return h && h.kind === 'file' ? h : null; }, function () { return null; });
    };
    win.addEventListener('dragenter', function (event) { if (keep(event)) showHint(event); });
    win.addEventListener('dragover', function (event) {
      if (!keep(event)) return;
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      showHint(event);
    });
    // The drag left the window (no element of it is entered next).
    win.addEventListener('dragleave', function (event) { if (!event.relatedTarget) hideHint(); });
    win.addEventListener('dragend', hideHint);
    win.addEventListener('drop', function (event) {
      hideHint();
      if (!keep(event)) return;
      var dt = event.dataTransfer;
      var file = dt.files && dt.files[0];
      if (!file || !commands) return;
      if (root.querySelector('.dialog-backdrop')) {
        store.set({ notice: App.ui.t('drop.busy', null, store.state.view), noticeAction: null });
        return;
      }
      var rest = dt.files.length - 1;
      var toMine = !!mineArea(event);
      var handle = handleOf(dt);
      Promise.all([bytesOf(file), handle]).then(function (got) {
        var given = { name: file.name, bytes: got[0], handle: got[1] };
        if (toMine) return frame.soundsGiven(given);
        return commands.bringInGiven(given).then(function (r) {
          if (rest > 0 && r && r.ok) store.set({ notice: App.ui.t('drop.rest', { name: file.name, n: rest }, store.state.view), noticeAction: null });
          return r;
        });
      }, function (e) {
        store.set({ notice: App.ui.t('import.failed', { file: file.name, reason: (e && e.message) || String(e) }, store.state.view) });
      });
    });
  }

  // doc: the page. win: its window; without one (in tests) the root is
  // labelled and nothing is drawn.
  App.start = function (doc, win) {
    var root = doc.getElementById('app');
    if (!root) return null;
    // The name comes from the identity file, never from text in the code.
    root.setAttribute('aria-label', App.identity.name);
    root.setAttribute('data-running-from', App.runningFrom());
    doc.title = App.identity.name;
    if (win && App.ui && App.ui.createFrame && root.appendChild) {
      // Which panels the user left open or folded, and the View chosen,
      // kept in the browser's storage through the platform layer. The
      // quick copy is read at once, so the first picture of the screen has
      // them as they were left; the settings proper are read a moment later
      // and put in place if they say otherwise. Each copy carries the time
      // it was saved, and get gives the one that stands by the one rule
      // (App.platform.newerCopy): a quick copy lost by the browser, or a
      // database write that never landed, does not undo a later choice.
      var kept = App.platform && App.platform.keptSettings ? App.platform.keptSettings() : null;
      var settings = kept ? { get: kept.get, set: kept.set } : null;
      var quick = App.platform && App.platform.quick ? App.platform.quick() : null;
      var view = App.ui.createViewChoice(settings, quick);
      // Settings' Made for (board desktop-32): new songs are made for that
      // machine, from the copy kept in the quick settings (ENG-012).
      var baseNewSong = App.ui.newSong;
      App.ui.newSong = function (v, o) {
        var made = quick && quick.get ? quick.get(MADE_FOR) : null;
        var m = made && App.core.machines && App.core.machines.machine(made);
        if (!m || !m.live || m.as || m === App.core.machines.listed()[0] || (o && o.target)) return baseNewSong(v, o);
        return baseNewSong(v, Object.assign({}, o || {}, { target: { machine: made, clock: m.chipClock } }));
      };
      // A new, empty song until one is opened, made for the View in use
      // (scale lock on in Simple view).
      // Simple view begins at the Start screen (slice 8).
      var store = App.ui.createStore({ song: App.ui.newSong(view.current()), view: view.current(), start: view.current() === 'simple' });
      store.subscribe(function (state, changed) {
        if (changed.indexOf('view') !== -1 && state.view !== view.current()) view.choose(state.view);
      });
      // A setting of the store kept in both places: the quick copy was put
      // in place at once; the copy that stands (kept.get) follows a moment
      // later and is put in place unless the user changed it meanwhile.
      var changedHere = {};
      var placing = false;
      store.subscribe(function (state, changed) {
        if (!placing) changed.forEach(function (k) { changedHere[k] = true; });
      });
      var placeLater = function (key, valid) {
        if (!settings) return null;
        return settings.get(key).then(function (saved) {
          if (!valid(saved) || changedHere[key] || saved === store.state[key]) return;
          var patch = {};
          patch[key] = saved;
          placing = true;
          try { store.set(patch); } finally { placing = false; }
        }, function () { return null; });
      };
      var later = [];
      // Made for: the copy that stands is read at start, and put back in the
      // quick copy where the browser lost it (kept.get makes the copies
      // agree), so every new song after start is made for it. Chromium from
      // the folder sometimes starts the reloaded page without the quick
      // copy: a new song after a reload was made for the 128K while the
      // database's copy said Pentagon [M, 14 December 2026, CI runner].
      // The first song of the visit was made before the database answered: if it is still the same empty song,
      // untouched, it is made again for the machine the database says, without a message; a song the user
      // has touched, or one opened or brought back, is left alone (D0k, 14 December 2026).
      var firstSong = store.state.song, firstView = view.current();
      if (settings) {
        later.push(settings.get(MADE_FOR).then(function (made) {
          var now = store.state.song;
          if (now !== firstSong || store.revision() !== 0 || store.canUndo()) return;
          if (made && quick && quick.get && quick.set && quick.get(MADE_FOR) !== made) quick.set(MADE_FOR, made);
          var again = App.ui.newSong(firstView);
          if (JSON.stringify(again.target || null) === JSON.stringify(now.target || null)) return;
          placing = true;
          try { store.set({ song: again }); } finally { placing = false; }
        }, function () { return null; }));
      }
      // The theme chosen (UIX-009): the quick copy is read at once so the
      // first picture has it; the settings proper follow a moment later.
      var THEME = 'theme';
      var savedTheme = quick && quick.get ? quick.get(THEME) : null;
      if (App.ui.THEMES.indexOf(savedTheme) !== -1) store.set({ theme: savedTheme });
      store.subscribe(function (state, changed) {
        if (changed.indexOf('theme') === -1) return;
        if (quick && quick.set) quick.set(THEME, state.theme);
        if (settings) settings.set(THEME, state.theme).then(null, function () { /* kept for this visit only */ });
      });
      later.push(placeLater(THEME, function (v) { return App.ui.THEMES.indexOf(v) !== -1; }));
      // The Pro layout, the grid's order and the typed-note switch (UIX-025,
      // UIX-026, FMT-037): the app reopens as it was left.
      [['proLayout', ['standard', 'classic', 'timeline']], ['gridOrder', ['chip', 'heard']], ['typedNote', ['replace', 'over']]].forEach(function (k) {
        var saved = quick && quick.get ? quick.get(k[0]) : null;
        if (k[1].indexOf(saved) !== -1) { var patch = {}; patch[k[0]] = saved; store.set(patch); }
        later.push(placeLater(k[0], function (v) { return k[1].indexOf(v) !== -1; }));
        store.subscribe(function (state, changed) {
          if (changed.indexOf(k[0]) === -1) return;
          if (quick && quick.set) quick.set(k[0], state[k[0]]);
          if (settings) settings.set(k[0], state[k[0]]).then(null, function () { /* kept for this visit only */ });
        });
      });
      // Time shown as and the background level (UIX-030): kept as the user set them.
      [['timeFirst', function (v) { return v === 'seconds' || v === 'bars'; }],
        ['timeDefault', function (v) { return !!v && (v.simple === 'seconds' || v.simple === 'bars') && (v.pro === 'seconds' || v.pro === 'bars'); }],
        ['backgroundLevel', function (v) { return typeof v === 'number' && v >= 10 && v <= 100; }],
        ['gameKb', function (v) { return typeof v === 'number' && v >= 1 && v <= 48 && Math.floor(v) === v; }],
        ['hoverWait', function (v) { return typeof v === 'number' && v >= 1 && v <= 10 && Math.floor(v) === v; }],
        // Settings > Help (UIX-016): kept as the user set them, on this device.
        ['hoverMode', function (v) { return App.ui.HOVER.MODES.indexOf(v) !== -1; }],
        ['hoverCard', function (v) { return App.ui.HOVER.CARDS.indexOf(v) !== -1; }],
        ['hoverSize', function (v) { return App.ui.HOVER.SIZES.indexOf(v) !== -1; }],
        // Text size (UIX-043): kept as the user set it, on this device.
        ['textSize', function (v) { return App.ui.TEXT_SIZES.some(function (s) { return s.id === v; }); }],
        // The front page (UIX-046): the Remember my choice tick and the card picked last, kept on this device.
        ['frontRemember', function (v) { return typeof v === 'boolean'; }],
        ['frontLast', function (v) { return App.ui.workWays.CARDS.indexOf(v) !== -1; }]].forEach(function (k) {
        var saved = quick && quick.get ? quick.get(k[0]) : null;
        if (k[1](saved)) { var patch = {}; patch[k[0]] = saved; store.set(patch); }
        later.push(placeLater(k[0], k[1]));
        store.subscribe(function (state, changed) {
          if (changed.indexOf(k[0]) === -1) return;
          if (quick && quick.set) quick.set(k[0], state[k[0]]);
          if (settings) settings.set(k[0], state[k[0]]).then(null, function () { /* kept for this visit only */ });
        });
      });
      // The Keys choice (UIX-042, UIX-040; ruling of 22 December 2026): kept on this device, never in a song; each
      // visit opens on what was used last, Try out on the very first. Record is never what a visit opens on (a
      // recording never starts by itself): Record chosen last is kept as Write.
      (function () {
        var valid = function (v) { return v === 'try' || v === 'write'; };
        var savedKeys = quick && quick.get ? quick.get('keys') : null;
        if (valid(savedKeys)) store.set({ keys: savedKeys });
        later.push(placeLater('keys', valid));
        var keep = function (v) {
          if (quick && quick.set) quick.set('keys', v);
          if (settings) settings.set('keys', v).then(null, function () { /* kept for this visit only */ });
        };
        store.subscribe(function (state, changed) {
          if (changed.indexOf('keys') !== -1) keep(state.keys);
          if (changed.indexOf('recording') !== -1 && state.recording !== null) keep('write');
        });
      })();
      // Follow (UIX-015): on when the app first starts, then as the user left it. A pause by a
      // hand scroll is not a choice and is not kept.
      var savedFollow = quick && quick.get ? quick.get('follow') : null;
      if (typeof savedFollow === 'boolean') store.set({ follow: savedFollow });
      later.push(placeLater('follow', function (v) { return typeof v === 'boolean'; }));
      store.subscribe(function (state, changed) {
        if (changed.indexOf('follow') === -1 || state.followPaused) return;
        if (quick && quick.set) quick.set('follow', state.follow);
        if (settings) settings.set('follow', state.follow).then(null, function () { /* kept for this visit only */ });
      });
      // Hearing what you do (interaction.md 1.9): on at first, then as the user left it in Settings.
      var savedHear = quick && quick.get ? quick.get('hearAsYouGo') : null;
      if (typeof savedHear === 'boolean') store.set({ hearAsYouGo: savedHear });
      later.push(placeLater('hearAsYouGo', function (v) { return typeof v === 'boolean'; }));
      store.subscribe(function (state, changed) {
        if (changed.indexOf('hearAsYouGo') === -1) return;
        if (quick && quick.set) quick.set('hearAsYouGo', state.hearAsYouGo);
        if (settings) settings.set('hearAsYouGo', state.hearAsYouGo).then(null, function () { /* kept for this visit only */ });
      });
      // A MIDI keyboard (EDT-007): off at first, then as the user left it in Settings.
      var savedMidi = quick && quick.get ? quick.get('useMidi') : null;
      if (typeof savedMidi === 'boolean') store.set({ useMidi: savedMidi });
      later.push(placeLater('useMidi', function (v) { return typeof v === 'boolean'; }));
      store.subscribe(function (state, changed) {
        if (changed.indexOf('useMidi') === -1) return;
        if (quick && quick.set) quick.set('useMidi', state.useMidi);
        if (settings) settings.set('useMidi', state.useMidi).then(null, function () { /* kept for this visit only */ });
      });
      App.ui.tracker.bindDisplay(store, settings, quick).forEach(function (k) { later.push(placeLater(k.key, k.valid)); });
      // What the quick copies put in place above is not a change made by the user.
      changedHere = {};
      var transport = App.ui.createTransport(store, win);
      var panels = App.ui.createPanelChoices(settings, quick);
      var keeper = keep(store, win, doc);
      var whole = keeper ? songs(store, keeper, win) : null;
      var frame = App.ui.createFrame(root, store, win, transport, panels, whole && whole.commands);
      if (whole && frame.soundsGiven) whole.takeSounds(frame.soundsGiven);
      var mark = function (name) { if (win.performance && win.performance.mark) win.performance.mark(name); };
      mark('frame-drawn');
      if (whole) fileKeys(win, root, whole.commands);
      fileDrops(win, root, store, whole && whole.commands, frame);
      if (whole) loadKeys(store, root, win);
      // The front page (UIX-046): what opens first. The restore offer is always first; then the card picked last where
      // Remember my choice is on; otherwise the front page (work-ways.js opening).
      var goTracker = function () {
        App.ui.useWay(store, 'trackers');
        return whole ? whole.lastSong() : null;
      };
      var goChoices = function () {
        if (store.state.view !== 'simple') store.set({ view: 'simple' });
        return whole ? whole.firstOpen(false) : store.set({ start: true });
      };
      var pickCard = function (card) {
        store.set({ frontLast: card });
        return card === 'tracker' ? goTracker() : goChoices();
      };
      // dismiss: opened from File > Start page, where Escape leaves the song as it is.
      var showFront = function (dismiss) {
        return App.load('front').then(function () {
          App.ui.showFrontPage(root, {
            remember: store.state.frontRemember, dismiss: dismiss === true,
            rememberChange: function (on) { store.set({ frontRemember: on }); },
            pick: pickCard
          });
        }, function () { /* not loaded: the app opens at the Start screen as before */ return goChoices(); });
      };
      var opened = function (offered) {
        var route = App.ui.workWays.opening(offered, store.state.frontRemember, store.state.frontLast);
        if (route === 'restore') return whole ? whole.firstOpen(true) : null;
        if (route === 'tracker') return goTracker();
        if (route === 'choices') return whole ? whole.firstOpen(false) : null;
        return showFront(false);
      };
      App.ui.app = {
        store: store, transport: transport, frame: frame, panels: panels, view: view, keeper: keeper,
        files: whole && whole.files,
        showEarlier: whole ? whole.commands.earlier : function () { return Promise.resolve(); },
        // Settings (board desktop-32), in either view.
        showSettings: whole ? whole.commands.settings : function () { return Promise.resolve(); },
        // File > Start page: the front page, always.
        showFront: function () { return showFront(true); },
        // Done when the saved panel choices are in place, and the restore
        // offer, if there is one, is on screen.
        ready: Promise.all([
          panels.load().then(function () { frame.measure(true); mark('panels-placed'); }),
          view.load().then(function (saved) {
            // The view saved from the last visit, Simple, begins at the Start screen too.
            if (saved && saved !== store.state.view) store.set(saved === 'simple' ? { view: saved, start: true } : { view: saved });
          }),
          Promise.all(later),
          whole ? whole.offerAtStart(root) : false
        ]).then(function (done) {
          return Promise.resolve(opened(done[3]));
        }).then(function (r) { return frame.settle().then(function () { return r; }, function () { return r; }); })
      };
    }
    return root;
  };

  if (window.document && typeof window.document.getElementById === 'function') {
    App.start(window.document, window);
  }
})();
