// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. Marks a test that is waiting for a roadmap
// item that is not built yet: the test is skipped with a reason that names
// the item, and the reporter in waiting-reporter.js counts and prints every
// one. Take the line out when the item is built and the test runs again.
'use strict';

const MARK = 'WAITING ';

// Call first in the test body: waitingFor(test, 'M4.4', 'the About screen').
function waitingFor(test, item, what) {
  test.skip(true, MARK + item + ': ' + what);
}

module.exports = { waitingFor, MARK };
