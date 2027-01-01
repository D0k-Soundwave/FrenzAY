// SPDX-License-Identifier: GPL-3.0-or-later
// The .xay reader's entry: a file of our AY format family read back into a
// song of cells (ENG-016, FMT-016, FMT-042; foundation.md 2.3).
//
//   readXaySong(bytes) -> { ok: true, song, machine, version, layout }
//                         or { ok: false, error }
//     A file of version 2.0 or later is read by xay.js (readXayFile): the
//     whole song from its song section. A file before 2.0 held the song
//     data of a player this app no longer has, and is refused with its
//     reason. A damaged file (too short, a wrong mark, an unknown version)
//     never throws.
//
// Pure: no page. Loaded with the exporters, after ay-family.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  function readXaySong(bytes) {
    var head = formats.ayFamily.read(bytes);
    if (!head.ok) return { ok: false, error: head.error };
    if (head.version >= 0x20) {
      if (!formats.readXayFile) return { ok: false, error: 'an .xay version this app does not read' };
      return formats.readXayFile(bytes);
    }
    return { ok: false, error: 'an .xay made before version 2.0, which held the song data of a player this app no longer has' };
  }

  formats.readXaySong = readXaySong;
})();
