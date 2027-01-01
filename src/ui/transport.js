// SPDX-License-Identifier: GPL-3.0-or-later
// Playing while editing (EDT-008): play, stop, play from the cursor, play
// one row, play a pattern or a block of rows round and round, and the
// sound of a note as it is typed. It joins the store (what the screen
// shows) to the engine's live player.
//
// The song is played by the sequencer into register frames and those are
// handed to the player, the same frames an export holds. A change made
// while the music plays is heard at once (UIX-024): the frames are made
// again and handed to the player at the frame now sounding, without a stop;
// a new player, at the same place, only when the clock, the chip or the
// spread changes.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // store: from createStore(). win: the window (for the sound output).
  // options: { createPlayer } to stand in for the engine's, in tests.
  function createTransport(store, win, options) {
    var o = options || {};
    var model = ui.transportModel;
    // Looked up when needed, so a test page can put its own in place.
    var makePlayer = function (settings) { return (o.createPlayer || App.engine.createPlayer)(settings); };
    var player = null;
    var playerFor = null;     // the song target the player was made for
    var starting = null;
    var current = null;       // while music plays: { song, request, view, views, countBase, last, trial }
                              // view: { sequence, plan, positions } of the frames last handed over;
                              // views: the same by the number the player gave them (gen)
    var handing = null;       // a new player being started to take over (a change of clock, chip or spread)
    var refreshing = false;   // a change is waiting to be made into frames
    var run = 0;              // goes up with every play and stop, so late news is dropped
    var cameFrom = null;      // where the screen was when play began
    var timers = [];
    var hearers = [];         // told the frame being heard, and null when nothing plays

    // The style sample sounding (the Start screen's): its id is in the
    // store while it sounds, so its button shows it and a second press stops it.
    var sample = null;        // { run } while one sounds
    function endSample() {
      if (!sample && store.state.sampling === null) return;
      sample = null;
      store.set({ sampling: null });
    }
    // A new sound or play: it takes over from whatever sounded before.
    function claim() { endSample(); return ++run; }

    function tellHeard(heard) { hearers.slice().forEach(function (fn) { fn(heard); }); }
    function mask() { return ui.mixerModel.maskFor(store.state.listening); }
    // Mute and solo per part (lane-model.js) and of the virtual channel's
    // track (Timeline): both heard through the frames made, playing only.
    function listenOptions() {
      var v = store.state.virtualListening;
      return { listen: store.state.partListening, virtual: v === 'mute' ? false : v === 'solo' ? 'only' : undefined };
    }

    function targetKey(song) {
      var t = song.target;
      var s = App.core.stereoOf(song);
      return [App.core.songChips.clocks(song).join(), t.chips, t.chipType.join(), App.core.songChips.stereos(song).join(), s.stereoWidth, t.machine, App.core.rateOf(song)].join('|');
    }

    function playerOptions(song) {
      var s = App.core.stereoOf(song);
      return {
        clock: song.target.clock, chipClocks: App.core.songChips.clocks(song), chips: song.target.chips, chipType: song.target.chipType,
        stereo: s.stereo, chipStereo: App.core.songChips.stereos(song), stereoWidth: s.stereoWidth, machine: song.target.machine, window: win
      };
    }

    // Joins a player to the screen: its news counts only while it is the
    // player in use.
    function wire(p) {
      if (p.listen) p.listen(mask());
      p.on('position', function (event) { if (player === p) onPosition(event); });
      p.on('ended', function (event) { if (player === p) onEnded(event); });
      // The browser may stop sound later; the header says so while it is stopped.
      p.on('state', function (st) {
        if (player === p) store.set({ audioStopped: st === 'suspended' || st === 'interrupted' });
      });
    }

    // The player for this song, started. Must first be reached from a
    // click or a key press: browsers refuse sound otherwise.
    function ready(trial) {
      var song = trial || store.state.song;
      var key = targetKey(song);
      if (player && playerFor === key) return starting;
      if (player) { player.close(); player = null; store.set({ audioStopped: false }); }
      player = makePlayer(playerOptions(song));
      playerFor = key;
      wire(player);
      var mine = player;
      starting = player.start().then(function () { return mine; }, function (error) {
        // Sound would not start. Forget this player, so that the next
        // Play or typed note makes another and tries again.
        if (player === mine) { player = null; playerFor = null; starting = null; }
        try { mine.close(); } catch { /* it never started */ }
        throw error;
      });
      return starting;
    }

    function clearTimers() {
      timers.forEach(function (id) { win.clearTimeout(id); });
      timers = [];
    }

    // Runs fn when the audio clock reaches `at`, so the playhead moves
    // when the frame is heard and not when it was queued.
    function when(at, fn) {
      var mine = run;
      var now = player && player.context ? player.context.currentTime : at;
      var wait = Math.round((at - now) * 1000);
      if (!(wait > 4)) { fn(); return; }
      timers.push(win.setTimeout(function () { if (mine === run) fn(); }, wait));
    }

    // event: { frame, at, gen, count }: the frame of the list numbered gen
    // that has begun, when it is heard on the audio clock, and how many
    // frames this player has begun since it was given the song.
    function onPosition(event) {
      if (!current) return;
      var playing = current;
      // A frame of a list given before this play began (a note's own sound
      // still finishing as Play selection starts) is not this play's.
      if (event.gen !== undefined && playing.firstGen !== undefined && event.gen < playing.firstGen) return;
      var view = (event.gen !== undefined && playing.views[event.gen]) || playing.view;
      var count = typeof event.count === 'number' ? playing.countBase + event.count : undefined;
      playing.last = { frame: event.frame, gen: event.gen, count: count };
      if (rest && (restDue(view, event.frame) || (rest.ready && restBegun()))) { try { restNow(); } catch (error) { fail(error); return; } }
      when(event.at, function () {
        if (current !== playing) return;
        var where = model.rowAt(view.sequence, view.plan.source(event.frame));
        if (!where) return;
        var patch = { playPosition: where.position, playRow: where.row };
        if (App.ui.following(store.state)) patch.position = where.position;
        store.set(patch);
        if (hearers.length) {
          // count: frames heard since Play, never going back while the song changes.
          tellHeard({ frame: event.frame, count: count, chips: view.plan.chips.map(function (list) { return list[event.frame]; }) });
        }
      });
    }

    function onEnded(event) {
      if (!current) {
        var mineSample = sample;
        if (mineSample && mineSample.run === run) when(event.at, function () { if (sample === mineSample) endSample(); });
        return;
      }
      var playing = current;
      // The end of a list given before this play began (a drum hit's own
      // sound ending on the audio thread as Play starts) is not this play's.
      if (event.gen !== undefined && playing.firstGen !== undefined && event.gen < playing.firstGen) return;
      when(event.at, function () { if (current === playing) finish(); });
    }

    function finish() {
      cancelRest();
      current = null;
      endSample();
      if (handing) { var h = handing; handing = null; try { h.close(); } catch { /* never started */ } }
      run += 1;
      clearTimers();
      store.set({ playing: false, playPosition: null, playRow: null });
      tellHeard(null);
    }

    function fail(error) {
      finish();
      store.set({ notice: error && error.message ? error.message : String(error) });
    }

    // request: as transport-model's plan() takes.
    var playingSong = null;   // the song in the store when Play was pressed
    function begin(request, trial) {
      var mine = claim();
      cancelRest();
      var wasPlaying = store.state.playing;
      playingSong = store.state.song;
      clearTimers();
      current = null;
      cameFrom = { position: store.state.position, row: store.state.row };
      // The press shows in the same frame (UIX-023): the sound may take a
      // moment to start, and a start that fails puts this back.
      if (!wasPlaying) store.set({ playing: true });
      // Each Play counts; following paused by a hand scroll resumes (UIX-015).
      var starts = { playStarts: (store.state.playStarts || 0) + 1 };
      if (store.state.followPaused) { starts.follow = true; starts.followPaused = false; } if (store.state.simpleFollowPaused) starts.simpleFollowPaused = false;
      store.set(starts);
      return ready(trial).then(function (p) {
        if (mine !== run) return false;
        var song = trial || store.state.song;
        // Mute and solo per part are heard through the planner (lane-model.js).
        var sequence = App.core.sequenceSong(song, listenOptions());
        wroteSince = [];
        var planned = model.plan(sequence, request);
        if (!planned || !App.core.songChips.frameCount(planned)) { if (!wasPlaying) finish(); return false; }
        var view = { sequence: sequence, plan: planned, positions: song.positions.slice() };
        current = { song: store.state.song, trial: !!trial, request: request, view: view, views: {}, countBase: 0, last: null };
        var gen = p.play(App.core.songChips.playable(planned.chips), {
          rate: App.core.rateOf(song),
          loopFrom: planned.loopFrom === null ? undefined : planned.loopFrom
        });
        if (gen !== undefined) { current.views[gen] = view; current.firstGen = gen; }
        store.set({ playing: true, notice: '' });
        return true;
      }).catch(function (error) { fail(error); return false; });
    }

    // The rows chosen as a block, or null: { fromRow, toRow }.
    function block() {
      var s = store.state;
      if (!s.anchor || s.anchor.row === s.row) return null;
      return { fromRow: Math.min(s.anchor.row, s.row), toRow: Math.max(s.anchor.row, s.row) };
    }

    // Play: a chosen block of rows if there is one; otherwise, with Loop
    // on, the pattern on screen round and round; otherwise the song from
    // the top of the pattern on screen.
    function play() {
      var s = store.state;
      var rows = block();
      if (rows) return begin({ what: 'block', position: s.position, fromRow: rows.fromRow, toRow: rows.toRow, loop: s.loop });
      if (s.loop) return begin({ what: 'block', position: s.position, fromRow: 0, toRow: store.pattern().rows - 1, loop: true });
      return begin({ what: 'song', position: s.position, row: 0 });
    }

    // The whole song from the start, as a saved file plays it (the Share
    // stage's Hear the file).
    function playSong() {
      return begin({ what: 'song', position: 0, row: 0 });
    }

    function playFromCursor() {
      var s = store.state;
      return begin({ what: 'song', position: s.position, row: s.row });
    }

    function playRow() {
      var s = store.state;
      return begin({ what: 'block', position: s.position, fromRow: s.row, toRow: s.row, loop: false });
    }

    // The pattern on screen from the cursor's row, then round and round,
    // until it is stopped.
    function playPattern() {
      var s = store.state;
      return begin({ what: 'pattern', position: s.position, row: s.row, lastRow: store.pattern().rows - 1 });
    }

    // Stop. The screen goes back to where play began; pressed again when
    // nothing is playing, it goes to the start of the song.
    function stop() {
      var was = store.state.playing;
      if (player) player.stop();
      finish();
      if (was) {
        if (cameFrom) store.set({ position: cameFrom.position, row: cameFrom.row });
      } else {
        store.set({ position: 0, row: 0, anchor: null });
      }
    }

    // Stops a style sample, or any short sound, where it is.
    function hush() {
      if (player) player.stop();
      run += 1;
      endSample();
    }

    // Pause: stop, and leave the cursor on the row that was sounding.
    function pause() {
      var s = store.state;
      var at = s.playPosition === null ? null : { position: s.playPosition, row: s.playRow };
      if (player) player.stop();
      finish();
      if (at) store.set({ position: at.position, row: at.row, anchor: null });
    }

    // A copy of the song heard from the top, as it would be on another chip or clock (Convert's Chip view): the
    // player is made for that copy, so the song is heard on that chip.
    function playTrial(trial) {
      return begin({ what: 'song', position: 0, row: 0 }, trial);
    }

    function toggle() { return store.state.playing ? (pause(), Promise.resolve(false)) : play(); }

    // The code that reads the state in force at a place loads on first use
    // (EDT-025); a note with a place waits for it, one without does not.
    function withState(place) {
      if (!place || App.core.stateAt || !App.load) return Promise.resolve();
      return App.load('stateHere').catch(function () { /* the note then sounds alone */ });
    }

    // The sound of one note, as it would sound in the song. Not while the
    // music plays. place: { position, row } where it is typed: it then sounds
    // with the state in force there, as Play from here starts (EDT-025).
    function sound(cell, channel, place) {
      if (store.state.playing || typeof cell.note !== 'number') return Promise.resolve(false);
      var mine = claim();
      var song = store.state.song;
      return Promise.all([ready(), withState(place)]).then(function (got) {
        var p = got[0];
        if (mine !== run) return false;
        var chips = model.noteFrames(song, cell, channel, App.core.sequenceSong, place);
        p.play(App.core.songChips.playable(chips), { rate: App.core.rateOf(song) });
        return true;
      }).catch(function (error) { store.set({ notice: error && error.message ? error.message : String(error) }); return false; });
    }

    // The sound of one note of a part (Simple view's roll): every click that
    // can make a sound does (BGN-005). Not while the music plays.
    // place: { position }, the block the note is in (EDT-025): it plays at
    // the speed in force where the block starts.
    function soundPart(part, n, place) {
      if (store.state.playing || !n || (typeof n.note !== 'number' && typeof n.pitch !== 'number') || part === 'drums') return Promise.resolve(false);
      var mine = claim();
      var song = store.state.song;
      return Promise.all([ready(), withState(place)]).then(function (got) {
        var p = got[0];
        if (mine !== run) return false;
        var chips = model.partNoteFrames(song, part, n, App.core.sequenceSong, place);
        p.play(App.core.songChips.playable(chips), { rate: App.core.rateOf(song) });
        return true;
      }).catch(function (error) { store.set({ notice: error && error.message ? error.message : String(error) }); return false; });
    }

    // The sound of drum hits on their own (the drum grid): one hit clicked,
    // or a beat from the Beats menu, or a kit tried on the Sounds stage
    // (`trial`, a copy of the song with that kit), `rows` steps long. Not
    // while the music plays.
    function soundDrums(hits, rows, trial) {
      if (store.state.playing || !hits || !hits.length) return Promise.resolve(false);
      var mine = claim();
      var song = trial || store.state.song;
      return ready().then(function (p) {
        if (mine !== run) return false;
        var chips = model.drumFrames(song, hits, rows || 1, App.core.sequenceSong);
        p.play(App.core.songChips.playable(chips), { rate: App.core.rateOf(song) });
        return true;
      }).catch(function (error) { store.set({ notice: error && error.message ? error.message : String(error) }); return false; });
    }

    // The sound of some parts' notes together (a chord pad, a chord set),
    // `rows` steps long. Not while the music plays. `trial`: a copy of the
    // song to hear them in (a sound tried on the Sounds stage, not kept).
    // opts.sample: the id of a style sample, shown in the store while it sounds.
    function soundParts(parts, rows, trial, opts) {
      if (store.state.playing || !parts) return Promise.resolve(false);
      var mine = claim();
      if (opts && opts.sample) { sample = { run: mine }; store.set({ sampling: opts.sample }); }
      var song = trial || store.state.song;
      return ready().then(function (p) {
        if (mine !== run) return false;
        var chips = model.partsFrames(song, parts, rows || 1, App.core.sequenceSong);
        p.play(App.core.songChips.playable(chips), { rate: App.core.rateOf(song) });
        return true;
      }).catch(function (error) {
        if (sample && sample.run === mine) endSample();
        store.set({ notice: error && error.message ? error.message : String(error) });
        return false;
      });
    }

    // Frames already made (one chip's registers, a list of 14 a frame),
    // played once: Hear it in the clash fixes list. Not while the music plays.
    // rate: frames a second where it is not the song's (Save as a WAV on the other machine).
    function soundFrames(frames, rate) {
      if (store.state.playing || !frames || !frames.length) return Promise.resolve(false);
      var mine = claim();
      var song = store.state.song;
      return ready().then(function (p) {
        if (mine !== run) return false;
        p.play(frames.map(function (r) { return Uint8Array.from(r); }), { rate: rate || App.core.rateOf(song) });
        return true;
      }).catch(function (error) { store.set({ notice: error && error.message ? error.message : String(error) }); return false; });
    }

    // A chosen stretch of the pattern on screen: from one step to another,
    // once, or round and round with loop (play selection, record).
    function playSpan(fromRow, toRow, loop) {
      return begin({ what: 'block', position: store.state.position, fromRow: fromRow, toRow: toRow, loop: !!loop });
    }

    // Play this and Play the choice (interaction.md 1.6): from a row of one position to a row of the
    // same or a later one, round and round until Stop. span: { fromPosition, fromRow, toPosition, toRow }.
    function playRange(span) {
      return begin({ what: 'span', fromPosition: span.fromPosition, fromRow: span.fromRow, toPosition: span.toPosition, toRow: span.toRow, loop: true });
    }

    // A second, separate player for the notes played while recording, so
    // that each key is heard over the music that plays. It is only for
    // listening; it is closed when the recording ends.
    var monitor = null;
    var monitorStarting = null;
    // part: a Simple part's name, or { channel } (a chip channel) for a note of the instrument in n.sample (Pro's
    // recording), as the grid's notes sound.
    function soundLive(part, n) {
      if (!n || (typeof n.note !== 'number' && typeof n.pitch !== 'number') || part === 'drums') return Promise.resolve(false);
      var song = store.state.song;
      if (!monitor) {
        var s = App.core.stereoOf(song);
        monitor = makePlayer({
          clock: song.target.clock, chipClocks: App.core.songChips.clocks(song), chips: song.target.chips, chipType: song.target.chipType,
          stereo: s.stereo, chipStereo: App.core.songChips.stereos(song), stereoWidth: s.stereoWidth, machine: song.target.machine, window: win
        });
        var mine = monitor;
        monitorStarting = monitor.start().then(function () { return mine; }, function (error) {
          if (monitor === mine) { monitor = null; monitorStarting = null; }
          try { mine.close(); } catch { /* it never started */ }
          throw error;
        });
      }
      return monitorStarting.then(function (p) {
        var chips = part && typeof part === 'object' ? model.noteFrames(song, n, part.channel, App.core.sequenceSong) : model.partNoteFrames(song, part, n, App.core.sequenceSong);
        p.play(App.core.songChips.playable(chips), { rate: App.core.rateOf(song) });
        return true;
      }).catch(function () { return false; });
    }
    function closeMonitor() {
      var m = monitor;
      monitor = null;
      monitorStarting = null;
      if (m) { try { m.close(); } catch { /* already closed */ } }
    }

    // Mute and solo are heard at once, playing or not (EDT-004).
    store.subscribe(function (state, changed) {
      if (changed.indexOf('listening') !== -1 && player && player.listen) player.listen(mask());
    });

    // ---- heard as you change it (UIX-024)

    // The request still fitting the changed song: a block's rows inside its
    // pattern, the start following its block. Null if its block is gone.
    function fitRequest(request, before, song) {
      var r = {};
      Object.keys(request).forEach(function (k) { r[k] = request[k]; });
      var moved = model.samePositions(before, song.positions)[r.position];
      if (r.what === 'span') {
        var map = model.samePositions(before, song.positions);
        var from = map[r.fromPosition], to = map[r.toPosition];
        if (from === undefined || from < 0 || to === undefined || to < from) return null;
        r.fromPosition = from; r.toPosition = to;
        r.fromRow = Math.min(r.fromRow, song.patterns[song.positions[from]].rows - 1);
        r.toRow = Math.min(r.toRow, song.patterns[song.positions[to]].rows - 1);
        return r;
      }
      if (moved === undefined || moved < 0) return r.what === 'song' ? { what: 'song', position: 0, row: 0 } : null;
      r.position = moved;
      var last = song.patterns[song.positions[r.position]].rows - 1;
      if (r.what === 'block') { r.toRow = Math.min(r.toRow, last); r.fromRow = Math.min(r.fromRow, r.toRow); }
      else if (r.what === 'pattern') { r.lastRow = last; r.row = Math.min(r.row, last); }
      else r.row = Math.min(r.row, last);
      return r;
    }

    // Takes on the frames just handed to the player.
    function adopt(view, request, gen) {
      current.view = view;
      current.request = request;
      if (gen !== undefined) {
        current.views[gen] = view;
        // Older lists can only be named by news already on its way.
        Object.keys(current.views).forEach(function (g) { if (Number(g) < gen - 16) delete current.views[g]; });
      }
    }

    // A song-wide edit written in slices (the store's 'slice', one-format.md
    // 5.4; src/ui/slices.js): while one runs, the frames are made keeping
    // each position's state (core.sequenceSong's keep), and a slice's frames
    // are made again from that keep, only the blocks it wrote played again
    // (reuse): every other position's frames are taken as they were, the
    // same frames as a whole play. wroteSince: the blocks the slices wrote
    // since the frames were last made, null where any other change came;
    // slicing: the last change was part of such an edit. Every other change,
    // and Play, makes the frames as ever, nothing kept.
    var wroteSince = null;
    var slicing = false;
    function noteChange(what, where) {
      if (what.indexOf('song') === -1 && what.indexOf('partListening') === -1 && what.indexOf('virtualListening') === -1) return;
      slicing = what.indexOf('slice') !== -1 && what.indexOf('song') !== -1;
      if (wroteSince && slicing && where && Array.isArray(where.patterns)) {
        where.patterns.forEach(function (b) { if (wroteSince.indexOf(b) === -1) wroteSince.push(b); });
      } else wroteSince = null;
    }
    // The listen options for the frames made now; `last` the sequence playing.
    function keptOptions(last) {
      var o = listenOptions();
      if (slicing && last && last.kept && wroteSince) o.reuse = { kept: last.kept, blocks: wroteSince.slice() };
      else if (slicing) o.keep = true;
      return o;
    }

    function framesOf(plan) { return App.core.songChips.playable(plan.chips); }
    function loopOf(plan) { return plan.loopFrom === null ? undefined : plan.loopFrom; }
    function frameCount(plan) { return App.core.songChips.frameCount(plan); }

    // ---- a change heard from the playing place first (UIX-024, NFR-011)
    // Every change while playing takes one path: the song is made into
    // frames from its top only until the place playing and LEAD frames after
    // it are made (core.sequenceSong's ahead, keeping what it played), and
    // those frames are handed over at once; the rest of the song is then made
    // in slices in idle time (the one paced clock, core.pacedClock), each
    // carrying on from what the one before kept (reuse, no block named), and
    // handed over whole when it is made. The frames are a whole play's from
    // the first (tests/golden/sequencer-ahead.test.js): only the time they
    // take to reach the player moves. A song the sequencer cannot keep for
    // (virtual notes, a loop end) has its rest made whole in one go.
    // LEAD: 3 s at 50 frames a second [C: 150 / 50]. The rest of the starter
    // song took 52 ms at 3x CPU on this PC, the whole song [M, 30 December
    // 2026, CDP profile]; at the slices' limit for a felt reaction, 100 ms
    // (ui.SLICE_LIMIT_MS [P: Nielsen 1993]), the rest is made 30 times over
    // before the frames handed run out [C: 3,000 / 100]. Where playing comes
    // within half of it of their end, the rest is made at once (restDue).
    var LEAD = 150;
    // A slice of the rest takes at most half a 20 ms frame [C: 20 / 2], so a
    // change made while one runs still has the other half to be handed over
    // in (the change is heard within one frame); it runs in idle time, and
    // within REST_WITHIN ms at the latest, two frames [C: 2 x 20].
    var SLICE_MS = 10;
    var REST_WITHIN = 40;
    var clock = o.clock || App.core.pacedClock(win);
    // While the rest is being made: { song (the song it is made for), sequence (made so far), request, perFrame (ms),
    // id (the idle call), gen (the number of the frames handed first), ready (the rest made, waiting for them to begin) }.
    var rest = null;
    function cancelRest() {
      if (rest && rest.id) clock.cancel(rest.id);
      rest = null;
    }
    // The song now made into frames for `request` with options `o`: a view.
    function makeView(song, request, opts) {
      var sequence = App.core.sequenceSong(song, opts);
      var planned = model.plan(sequence, request);
      return { sequence: sequence, plan: planned && frameCount(planned) ? planned : null, positions: song.positions.slice() };
    }
    // The options that carry on from a sequence made so far, `more` frames further (all the rest where null).
    function carryOn(sequence, more) {
      var opts = listenOptions();
      if (!sequence.kept) return opts;
      opts.reuse = { kept: sequence.kept, blocks: [] };
      if (more !== null) opts.ahead = { frames: sequence.frames.length + more };
      return opts;
    }
    // The frame of `view`'s plan now playing: the last the player told of,
    // followed from the frames it was playing then.
    function playingIn(view) {
      var last = current.last;
      if (!last || last.frame === undefined) return 0;
      var from = (last.gen !== undefined && current.views[last.gen]) || view;
      if (from === view) return last.frame;
      var map = model.follow(from, view);
      return map[Math.min(last.frame, map.length - 1)];
    }
    // The song as it is now, made into frames for what is playing, from the
    // top as far as `from`'s frame `at` and LEAD frames on (all of it where
    // that needs it): { request, view, map (from's frames to the view's) }, or null.
    function viewNow(from, at) {
      var song = store.state.song;
      var request = fitRequest(current.request, current.view.positions, song);
      if (!request) return null;
      var opts = keptOptions(current.view.sequence);
      if (!opts.reuse) opts.keep = true;
      var length = frameCount(from.plan);
      opts.ahead = { frames: from.plan.source(Math.max(0, Math.min(at, length - 1))) + LEAD };
      wroteSince = [];
      for (;;) {
        var t = clock.now();
        var view = makeView(song, request, opts);
        var made = view.sequence.frames.length;
        if (!view.sequence.partial) return view.plan ? { request: request, view: view, map: model.follow(from, view) } : null;
        if (view.plan) {
          var map = model.follow(from, view);
          if (map[Math.min(at, map.length - 1)] + LEAD <= frameCount(view.plan)) {
            rest = { song: song, sequence: view.sequence, request: request, perFrame: (clock.now() - t) / Math.max(1, made), id: null };
            return { request: request, view: view, map: map };
          }
        }
        // Not far enough (a slower tempo, a block further on): twice as far, carrying on.
        opts = carryOn(view.sequence, made + LEAD);
      }
    }
    // The next slice of the rest, as many frames as fit in SLICE_MS by the
    // last slice's time a frame (at least LEAD); handed over when it is the end.
    function restSlice(mine) {
      if (!rest || mine !== run || !current) return;
      rest.id = null;
      rest.token = null;
      var t = clock.now();
      var before = rest.sequence.frames.length;
      var more = Math.max(LEAD, Math.floor(SLICE_MS / Math.max(rest.perFrame, 1e-6)));
      var view = makeView(rest.song, rest.request, carryOn(rest.sequence, more));
      if (view.sequence.partial) {
        rest.perFrame = (clock.now() - t) / Math.max(1, view.sequence.frames.length - before);
        rest.sequence = view.sequence;
        restLater(mine);
        return;
      }
      // Handed over once the player has begun the frames handed first, so
      // they are heard and the two lists never reach it in the same frame.
      if (restBegun()) handRest(view);
      else rest.ready = view;
    }
    // Whether the player has begun the frames handed first (or tells of no frames at all).
    function restBegun() {
      var last = current.last;
      return rest.gen === undefined || !last || (last.gen !== undefined && last.gen >= rest.gen);
    }
    // The rest made whole now (playing has come near the end of what was handed over).
    function restNow() {
      if (!rest) return;
      if (rest.id) clock.cancel(rest.id);
      handRest(rest.ready || makeView(rest.song, rest.request, carryOn(rest.sequence, null)));
    }
    function handRest(view) {
      var request = rest.request;
      rest = null;
      if (!view.plan) { player.stop(); finish(); return; }
      var gen = player.replace(framesOf(view.plan), { loopFrom: loopOf(view.plan), map: model.follow(current.view, view) });
      adopt(view, request, gen);
    }
    function startRest(gen) { if (rest) { rest.gen = gen; restLater(run); } }
    // The next slice in idle time; each call its own token, so a clock that
    // runs it at once (a test's) leaves the slice it ran to name its own next.
    function restLater(mine) {
      var token = {};
      rest.token = token;
      var id = clock.idle(function () { if (rest && rest.token === token) restSlice(mine); }, REST_WITHIN);
      if (rest && rest.token === token) rest.id = id;
    }
    // Whether playing, at frame `frame` of `view`, has come within half of LEAD of the end of the frames handed over.
    function restDue(view, frame) {
      return view === current.view && frame + LEAD / 2 >= frameCount(view.plan);
    }

    // Makes the frames again and hands them over at the frame now sounding.
    function refresh() {
      refreshing = false;
      if (!current || current.trial || !player) return;
      var song = store.state.song;
      var key = targetKey(song);
      if (key !== playerFor || !player.replace) { handOver(key); return; }
      if (handing) { var h = handing; handing = null; try { h.close(); } catch { /* never started */ } }
      cancelRest();
      var now = viewNow(current.view, playingIn(current.view));
      if (!now) { player.stop(); finish(); return; }
      var gen = player.replace(framesOf(now.view.plan), { loopFrom: loopOf(now.view.plan), map: now.map });
      adopt(now.view, now.request, gen);
      startRest(gen);
    }

    // The clock, the chip or the spread changed: a new player takes over at
    // the frame the old one has reached. The old one plays on until then.
    function handOver(key) {
      if (handing && handing.key === key) return;
      if (handing) { try { handing.close(); } catch { /* never started */ } }
      var mine = run;
      var fresh = makePlayer(playerOptions(store.state.song));
      fresh.key = key;
      handing = fresh;
      fresh.start().then(function () {
        if (mine !== run || handing !== fresh || !current) { try { fresh.close(); } catch { /* gone */ } return; }
        handing = null;
        if (targetKey(store.state.song) !== key) { try { fresh.close(); } catch { /* gone */ } refresh(); return; }
        var last = current.last;
        var from = (last && last.gen !== undefined && current.views[last.gen]) || current.view;
        cancelRest();
        var now = viewNow(from, last ? last.frame + 1 : 0);
        if (!now) { if (player) player.stop(); finish(); return; }
        var map = now.map;
        var plan = now.view.plan;
        var startAt = last ? map[Math.min(last.frame + 1, map.length - 1)] : map[0];
        if (startAt >= App.core.songChips.frameCount(plan)) {
          if (plan.loopFrom === null) { cancelRest(); if (player) player.stop(); finish(); return; }
          startAt = plan.loopFrom;
        }
        var old = player;
        // What the old player reported but has not yet been heard is not shown.
        clearTimers();
        player = fresh;
        playerFor = key;
        starting = Promise.resolve(fresh);
        wire(fresh);
        if (old) { try { old.close(); } catch { /* already closed */ } }
        if (last && typeof last.count === 'number') current.countBase = last.count;
        var gen = fresh.play(framesOf(plan), { rate: App.core.rateOf(store.state.song), loopFrom: loopOf(plan), startAt: startAt });
        current.views = {};
        // The new player numbers its lists from its own first: this play's lists start there.
        if (gen !== undefined) current.firstGen = gen;
        adopt(now.view, now.request, gen);
        startRest(gen);
      }, function (error) {
        // The new player would not start: the old one plays on as it was.
        if (handing === fresh) handing = null;
        try { fresh.close(); } catch { /* never started */ }
        store.set({ notice: error && error.message ? error.message : String(error) });
      });
    }

    function safeRefresh() {
      try { refresh(); } catch (error) {
        refreshing = false;
        store.set({ notice: error && error.message ? error.message : String(error) });
      }
    }

    // The first change in a moment is handed over at once, before the
    // screen redraws, so it is heard as soon as it can be; any more in the
    // same moment are made into frames once, together, straight after.
    var handedThisMoment = false;
    function changed() {
      if (!current) return;
      if (handedThisMoment) { refreshing = true; return; }
      handedThisMoment = true;
      Promise.resolve().then(function () {
        handedThisMoment = false;
        if (refreshing) safeRefresh();
      });
      safeRefresh();
    }

    // A change about to be made, planned ahead while the song plays (UIX-024):
    // change(song) changes a copy of the song (true if it changed it). The
    // copy is made into frames after the present task, and only the planner's
    // block plans are kept (core.planBlockFull), so when the change is made
    // its frames are handed over without planning them then. Nothing is
    // heard and nothing on screen changes; a later call replaces an earlier
    // one not yet run. Used where the change is shown before it is made (the
    // Tempo box's Use).
    var ahead = null;
    function planAhead(change) {
      if (ahead !== null) { win.clearTimeout(ahead); ahead = null; }
      if (!current || current.trial || !player || typeof change !== 'function') return;
      var mine = run;
      ahead = win.setTimeout(function () {
        ahead = null;
        if (mine !== run || !current) return;
        try {
          var copy = JSON.parse(JSON.stringify(store.state.song));
          if (change(copy)) App.core.sequenceSong(copy, listenOptions());
        } catch { /* planned when it is made instead */ }
      }, 0);
    }

    // Any change to the song, undo and redo included, and mute and solo per
    // part (heard through the planner, lane-model.js), while it plays.
    // Another song opened stops what plays.
    store.subscribe(function (state, what, where) {
      noteChange(what, where);
      var song = what.indexOf('song') !== -1;
      if (!song && what.indexOf('partListening') === -1 && what.indexOf('virtualListening') === -1) return;
      if (song && (state.playing || current) && state.song !== (current ? current.song : playingSong)) {
        if (player) player.stop();
        finish();
        return;
      }
      if (current && !current.trial) changed();
    });

    return {
      // Seconds from starting a sound to hearing it: the audio output's own latency, 0 before sound has started.
      latency: function () { var c = player && player.context; return c ? (c.baseLatency || 0) + (c.outputLatency || 0) : 0; },
      play: play,
      playFromCursor: playFromCursor,
      playSpan: playSpan,
      playRange: playRange,
      // What is playing now, as transport-model's plan() takes it, or null.
      request: function () { return current ? current.request : null; },
      // Whether the rest of the song after a change while playing is still being made (or waits to be handed over).
      restPending: function () { return !!rest; },
      soundLive: soundLive,
      closeMonitor: closeMonitor,
      // The player, made and started (from a click or a key press).
      prepare: function () { return ready(); },
      planAhead: planAhead,
      playSong: playSong,
      playTrial: playTrial,
      playRow: playRow,
      playPattern: playPattern,
      stop: stop,
      hush: hush,
      pause: pause,
      toggle: toggle,
      sound: sound,
      soundPart: soundPart,
      soundDrums: soundDrums,
      soundParts: soundParts,
      soundFrames: soundFrames,
      block: block,
      // fn({ frame, chips: [registers for each chip] }) as each frame of
      // the music sounds, and fn(null) when it stops. Returns a function
      // that stops telling it.
      onHeard: function (fn) {
        hearers.push(fn);
        return function () { hearers = hearers.filter(function (f) { return f !== fn; }); };
      },
      // Turns sound back on after the browser stopped it.
      resumeSound: function () { return player ? player.resume() : Promise.resolve(); },
      player: function () { return player; }
    };
  }

  ui.createTransport = createTransport;
})();
