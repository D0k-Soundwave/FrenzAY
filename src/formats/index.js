// SPDX-License-Identifier: GPL-3.0-or-later
// Importers and exporters. Pure functions on bytes and songs. Loaded on
// first use.
// Files in this folder attach their public functions to App.formats.
//
// The export pipelines (ENG-016; the foundation's export structure): the
// common stages (the song on its machine, the plan, the sequencer's
// frames) are the app's own, the same for every machine; then each machine
// goes down the branch its row of the machine table names (row.pipeline):
// that machine family's packing, player and container. One entry today,
// 'spectrum'. A branch names its makers, which are looked up when a file
// is made, so this list loads before them.
//
//   PIPELINES                  { id: { id, family, files, makers, wraps, build, game } }
//     files    the files the branch makes, in the Export dialog's ids
//     makers   file id -> the exporter that makes it (formats.<name>)
//     wraps    file id -> { from, by }: made from another file's bytes
//     build    the exporter of the build behind the program file
//     game     the exporter of the build behind the game file
//   pipelineFor(machine)       -> { ok: true, pipeline } or a refusal
//                                 { ok: false, id: 'export.pipeline.unknown', values: { machine, pipeline } }
//   makes(machine, file)       whether the machine's pipeline makes the file
//   exportFor(file, song, o)   the file made by the branch (machine: o.target,
//                              else the song's); a file the branch does not
//                              make: { ok: false, id: 'export.pipeline.file', values: { file, pipeline } }
//   exportForSteps(file, song, o)   the same as steps for a paced run (UIX-023)
//   buildFor(song, o), gameFor(song, o)   the branch's builds
//   playersFor(machine)        the players of the list (App.players.LIST)
//                              the machine's row names, in its order
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var PIPELINES = Object.freeze({
    spectrum: Object.freeze({
      id: 'spectrum',
      family: 'spectrum',
      files: Object.freeze(['tap', 'tzx', 'asm', 'xay']),
      makers: Object.freeze({ tap: 'exportTap', asm: 'exportGame', xay: 'writeXay' }),
      wraps: Object.freeze({ tzx: Object.freeze({ from: 'tap', by: 'tzxFromTap' }) }),
      build: 'buildSpectrum',
      game: 'buildGame'
    })
  });

  function pipelineFor(machine) {
    var name = App.core && App.core.machines ? App.core.machines.pipelineOf(machine) : null;
    var p = name && Object.prototype.hasOwnProperty.call(PIPELINES, name) ? PIPELINES[name] : null;
    if (p) return { ok: true, pipeline: p };
    return { ok: false, id: 'export.pipeline.unknown', values: { machine: machine, pipeline: name },
      error: 'No export is made for this machine yet.' };
  }
  function makes(machine, file) {
    var r = pipelineFor(machine);
    return r.ok && r.pipeline.files.indexOf(file) !== -1;
  }
  function machineOf(song, o) {
    return (o && o.target) || (song && song.target && song.target.machine);
  }
  // One stage of the branch, by the exporter it names.
  function stage(song, o, pick) {
    var r = pipelineFor(machineOf(song, o));
    if (!r.ok) return r;
    var name = pick(r.pipeline);
    if (!name) return null;
    return formats[name](song, o);
  }
  function exportFor(file, song, o) {
    var made = stage(song, o, function (p) { return p.makers[file]; });
    if (made) return made;
    return { ok: false, id: 'export.pipeline.file', values: { file: file, pipeline: pipelineFor(machineOf(song, o)).pipeline.id },
      error: 'This file is not made for this machine.' };
  }
  // The same file as steps, for a paced run (UIX-023): a maker with steps
  // (formats.<name>Steps) hands back between them; any other is one step.
  // exportFor is this run straight through.
  function* exportForSteps(file, song, o) {
    var r = pipelineFor(machineOf(song, o));
    var name = r.ok ? r.pipeline.makers[file] : null;
    if (name && typeof formats[name + 'Steps'] === 'function') return yield* formats[name + 'Steps'](song, o);
    yield file;
    return exportFor(file, song, o);
  }
  function buildFor(song, o) { return stage(song, o, function (p) { return p.build; }); }
  function gameFor(song, o) { return stage(song, o, function (p) { return p.game; }); }
  function playersFor(machine) {
    var r = pipelineFor(machine);
    var row = App.core.machines.machine(machine);
    if (!r.ok || !row || !App.players || !App.players.player) return [];
    return row.players.map(function (id) { return App.players.player(id); })
      .filter(function (p) { return p && p.family === r.pipeline.family; });
  }

  formats.PIPELINES = PIPELINES;
  formats.pipelineFor = pipelineFor;
  formats.makes = makes;
  formats.exportFor = exportFor;
  formats.exportForSteps = exportForSteps;
  formats.buildFor = buildFor;
  formats.gameFor = gameFor;
  formats.playersFor = playersFor;
})();
