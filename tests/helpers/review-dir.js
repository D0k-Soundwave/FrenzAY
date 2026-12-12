// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. Where browser tests save review pictures.
// By default a git-ignored folder, capture-out/review/design, so a test run
// never rewrites the committed pictures in docs/design/review/. A job asked
// for the committed pictures runs the tests with REVIEW_PICTURES=docs.
// See docs/11, "Review pictures".
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const COMMITTED = path.join(ROOT, 'docs', 'design', 'review');
const SCRATCH = path.join(ROOT, 'capture-out', 'review', 'design');

function reviewDir() {
  const dir = process.env.REVIEW_PICTURES === 'docs' ? COMMITTED : SCRATCH;
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

module.exports = { reviewDir, COMMITTED, SCRATCH };
