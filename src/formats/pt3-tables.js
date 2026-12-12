// SPDX-License-Identifier: GPL-3.0-or-later
// The tables a PT3 player supplies: tone periods for each note, and how a
// channel's volume scales a sample line's volume. A PT3 file holds neither;
// it names a note table (0 to 3) and the version of the tracker that saved
// it, and the player does the rest. So these numbers are part of what a PT3
// file means.
//
// Every value here was measured, not copied: probe songs that ask for each
// entry in turn were played in a reference player and the chip registers it
// wrote were read back (PT3 specification, section 18; scripts/pt3-probes.js
// and scripts/read-pt3-probes.js). The tables are as the player has them,
// oddities included: in table 1, B-2 is 1021 where halving the octave below
// would give 1008, and A#-4 is 266 where it would give 267.
//
// Note tables 0, 2 and 3 come in an older and a newer set, chosen by the
// version in the file's header. Measured with version 3.3 (older) and 3.6
// (newer); the specification puts the change at 3.4. Table 1 is the same in
// both. The volume table also has an older and a newer form: measured with
// 3.4 (older) and 3.6 (newer); the specification puts the change at 3.5.
//
//   pt3NoteTable(number, version)  -> { periods: [96], name, set: 'old', 'new' or 'both' }
//   pt3VolumeTable(version)        -> { table: [16 rows of 16], set: 'old' or 'new' }
//   PT3_NOTE_TABLES, PT3_VOLUME_TABLES: the tables themselves, by name
//
// Pure data. Loaded on first use, before the PT3 reader.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var NEWER_NOTES_FROM = 4;      // version 3.4 and later: the newer note tables
  var NEWER_VOLUME_FROM = 5;     // version 3.5 and later: the newer volume table

  // 96 tone periods each: 8 octaves of 12 notes, C-1 first.
  var NOTE_TABLES = {
    '1': [
      3832, 3600, 3424, 3200, 3032, 2856, 2696, 2544, 2400, 2272, 2136, 2016,
      1916, 1800, 1712, 1600, 1516, 1428, 1348, 1272, 1200, 1136, 1068, 1021,
      958, 900, 856, 800, 758, 714, 674, 636, 600, 568, 534, 504,
      479, 450, 428, 400, 379, 357, 337, 318, 300, 284, 266, 252,
      239, 225, 214, 200, 189, 178, 168, 159, 150, 142, 133, 126,
      119, 112, 107, 100, 94, 89, 84, 79, 75, 71, 66, 63,
      59, 56, 53, 50, 47, 44, 42, 39, 37, 35, 33, 31,
      29, 28, 26, 25, 23, 22, 21, 19, 18, 17, 16, 15
    ],
    '0-old': [
      3105, 2931, 2766, 2611, 2464, 2326, 2195, 2072, 1956, 1846, 1742, 1645,
      1552, 1465, 1383, 1305, 1232, 1163, 1097, 1036, 978, 923, 871, 822,
      776, 732, 691, 652, 616, 581, 548, 518, 489, 461, 435, 411,
      388, 366, 345, 326, 308, 290, 274, 259, 244, 230, 217, 205,
      194, 183, 172, 163, 154, 145, 137, 129, 122, 115, 108, 102,
      97, 91, 86, 81, 77, 72, 68, 64, 61, 57, 54, 51,
      48, 45, 43, 40, 38, 36, 34, 32, 30, 28, 27, 25,
      24, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12
    ],
    '0-new': [
      3106, 2931, 2767, 2611, 2465, 2327, 2196, 2073, 1956, 1847, 1743, 1645,
      1553, 1466, 1383, 1306, 1232, 1163, 1098, 1036, 978, 923, 871, 823,
      776, 733, 692, 653, 616, 582, 549, 518, 489, 462, 436, 411,
      388, 366, 346, 326, 308, 291, 274, 259, 245, 231, 218, 206,
      194, 183, 173, 163, 154, 145, 137, 130, 122, 115, 109, 103,
      97, 92, 86, 82, 77, 73, 69, 65, 61, 58, 54, 51,
      49, 46, 43, 41, 39, 36, 34, 32, 31, 29, 27, 26,
      24, 23, 22, 20, 19, 18, 17, 16, 15, 14, 13, 12
    ],
    '2-old': [
      3390, 3200, 3020, 2850, 2690, 2540, 2396, 2262, 2136, 2016, 1902, 1796,
      1695, 1600, 1510, 1425, 1345, 1270, 1198, 1131, 1068, 1008, 951, 898,
      847, 800, 755, 712, 673, 635, 599, 566, 534, 504, 476, 449,
      424, 400, 377, 356, 336, 317, 300, 283, 267, 252, 238, 224,
      212, 200, 189, 178, 168, 159, 150, 141, 133, 126, 119, 112,
      106, 100, 94, 89, 84, 80, 75, 71, 67, 63, 60, 56,
      53, 50, 47, 45, 42, 40, 38, 36, 34, 32, 30, 29,
      27, 26, 25, 24, 21, 20, 19, 18, 17, 16, 15, 14
    ],
    '2-new': [
      3344, 3157, 2980, 2812, 2655, 2506, 2365, 2232, 2107, 1989, 1877, 1772,
      1672, 1578, 1490, 1406, 1327, 1253, 1182, 1116, 1053, 994, 939, 886,
      836, 789, 745, 703, 664, 626, 591, 558, 527, 497, 469, 443,
      418, 395, 372, 352, 332, 313, 296, 279, 263, 249, 235, 221,
      209, 197, 186, 176, 166, 157, 148, 140, 132, 124, 117, 111,
      105, 99, 93, 88, 83, 78, 74, 70, 66, 62, 59, 55,
      52, 49, 47, 44, 41, 39, 37, 35, 33, 31, 29, 28,
      26, 25, 23, 22, 21, 20, 18, 17, 16, 15, 14, 13
    ],
    '3-old': [
      3290, 3106, 2931, 2767, 2611, 2465, 2327, 2196, 2073, 1956, 1847, 1743,
      1645, 1553, 1466, 1383, 1306, 1232, 1163, 1098, 1036, 978, 923, 871,
      823, 776, 733, 692, 653, 616, 582, 549, 518, 489, 462, 436,
      411, 388, 366, 346, 326, 308, 291, 275, 259, 245, 231, 218,
      206, 194, 183, 173, 163, 154, 145, 137, 130, 122, 115, 109,
      103, 97, 92, 86, 82, 77, 73, 69, 65, 61, 58, 54,
      51, 49, 46, 43, 41, 39, 36, 34, 32, 31, 29, 27,
      26, 24, 23, 22, 20, 19, 18, 17, 16, 15, 14, 13
    ],
    '3-new': [
      3290, 3106, 2931, 2767, 2611, 2465, 2327, 2196, 2073, 1956, 1847, 1743,
      1645, 1553, 1466, 1383, 1306, 1232, 1163, 1098, 1036, 978, 923, 871,
      823, 776, 733, 692, 653, 616, 582, 549, 518, 489, 462, 436,
      411, 388, 366, 346, 326, 308, 291, 274, 259, 245, 231, 218,
      206, 194, 183, 173, 163, 154, 145, 137, 130, 122, 115, 109,
      103, 97, 92, 86, 82, 77, 73, 69, 65, 61, 58, 54,
      51, 49, 46, 43, 41, 39, 36, 34, 32, 31, 29, 27,
      26, 24, 23, 22, 20, 19, 18, 17, 16, 15, 14, 13
    ]
  };

  var NAMES = ['Pro Tracker', 'Sound Tracker', 'ASM / PSC', 'Real'];

  // Row: channel volume 0 to 15. Column: the sample line's volume 0 to 15.
  // A PT3 file cannot ask for channel volume 0, so that row was not
  // measured; it is silence.
  var VOLUME_TABLES = {
    'old': [
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1],
      [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2],
      [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3],
      [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4],
      [0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5],
      [0, 0, 0, 1, 1, 2, 2, 3, 3, 3, 4, 4, 5, 5, 6, 6],
      [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7],
      [0, 0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6, 7, 7, 8],
      [0, 0, 1, 1, 2, 3, 3, 4, 5, 5, 6, 6, 7, 8, 8, 9],
      [0, 0, 1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 8, 8, 9, 10],
      [0, 0, 1, 2, 3, 3, 4, 5, 6, 6, 7, 8, 9, 9, 10, 11],
      [0, 0, 1, 2, 3, 4, 4, 5, 6, 7, 8, 8, 9, 10, 11, 12],
      [0, 0, 1, 2, 3, 4, 5, 6, 7, 7, 8, 9, 10, 11, 12, 13],
      [0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
    ],
    'new': [
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1],
      [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2],
      [0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3],
      [0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4],
      [0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5],
      [0, 0, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4, 5, 5, 6, 6],
      [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7],
      [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8],
      [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 7, 7, 8, 8, 9],
      [0, 1, 1, 2, 3, 3, 4, 5, 5, 6, 7, 7, 8, 9, 9, 10],
      [0, 1, 1, 2, 3, 4, 4, 5, 6, 7, 7, 8, 9, 10, 10, 11],
      [0, 1, 2, 2, 3, 4, 5, 6, 6, 7, 8, 9, 10, 10, 11, 12],
      [0, 1, 2, 3, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 12, 13],
      [0, 1, 2, 3, 4, 5, 6, 7, 7, 8, 9, 10, 11, 12, 13, 14],
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
    ]
  };

  function pt3NoteTable(number, version) {
    if (number !== 0 && number !== 1 && number !== 2 && number !== 3) return null;
    var set = number === 1 ? 'both' : (version < NEWER_NOTES_FROM ? 'old' : 'new');
    var key = number === 1 ? '1' : number + '-' + set;
    return { periods: NOTE_TABLES[key].slice(), name: NAMES[number], set: set };
  }

  function pt3VolumeTable(version) {
    var set = version < NEWER_VOLUME_FROM ? 'old' : 'new';
    return { table: VOLUME_TABLES[set].map(function (row) { return row.slice(); }), set: set };
  }

  formats.pt3NoteTable = pt3NoteTable;
  formats.pt3VolumeTable = pt3VolumeTable;
  formats.PT3_NOTE_TABLES = NOTE_TABLES;
  formats.PT3_VOLUME_TABLES = VOLUME_TABLES;
})();
