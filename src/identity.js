// SPDX-License-Identifier: GPL-3.0-or-later
// The one identity file (NFR-009). The product name, short name, project file
// extension and web address are set here and nowhere else in the app. Code
// reads them from App.identity; text shown to users uses the {app} mark in the
// string table. The name is a working name and may change: use
// `node scripts/rename.js` to change it, never search and replace by hand.
'use strict';
(function () {
  var App = window.App = window.App || {};

  App.identity = Object.freeze({
    name: 'FrenzAY',
    shortName: 'FrenzAY',
    packageName: 'frenzay',
    fileExtension: '.FrenzAY',
    webAddress: 'https://d0k-soundwave.github.io/FrenzAY/',
    // The sound file (SND-011): one or many sounds from My sounds. Its
    // extension follows the project file's; the mark inside it is neutral
    // and never changes, so sound files saved under any name still open.
    soundFileExtension: '.FrenzAYsounds',
    soundFileMark: 'ay-song-sounds',
    // The author's GitHub page, linked from the About screen's Made by line
    // (D0k, 12 December 2026).
    authorAddress: 'https://github.com/D0k-Soundwave',

    // The version, read as App.version and shown on the About screen. Its one
    // source is package.json's version, copied here by the release tool
    // (node scripts/set-version.js 1.0.0, or with no version to copy it again)
    // and in the release copy; never set by hand.
    version: '0.0.0',

    // The release date as the About screen shows it, for example '5 December 2026'.
    // Left empty until a release is made; the screen then shows the version alone.
    releaseDate: '',

    // Where the source code is published, for the About screen's Source code
    // link (GPL obligation, docs/09-licensing.md). The repository the work is
    // pushed to; it must be public before the first release.
    sourceAddress: 'https://github.com/D0k-Soundwave/FrenzAY',

    // Extensions used under earlier names. Project files are recognised by a
    // neutral mark inside the file, so these only matter for file pickers.
    oldFileExtensions: Object.freeze([]),

    // The few places a browser or a tool needs the name as fixed text. The
    // rename tool rewrites these; the name test allows the name only here
    // and in this file. Paths are relative to the repository root.
    fixedTextFiles: Object.freeze([
      'index.html',
      'package.json',
      'package-lock.json',
      'README.md'
    ])
  });
})();
