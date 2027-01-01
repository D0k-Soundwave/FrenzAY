// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-029, FMT-042, EXP-044, EXP-008, EXP-012, OPT-004, SND-009. The
// built-in songs on the one format, batch 3: five example songs and three looping purpose starters
// (src/presets/built-in-songs.js), each held to the automatic checks
// (tests/helpers/built-in-songs.js checks). One part of the built-in songs
// test (built-in-songs.test.js has the list and batches 1 and 2).
'use strict';
const B = require('../../helpers/built-in-songs.js');

for (const e of B.done()) if (e.batch === 3) B.checks(e);
