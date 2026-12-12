// SPDX-License-Identifier: GPL-3.0-or-later
// Makes the About screen's licence text (docs/design/about.md section 2,
// "Read the licence") from LICENSES/GPL-3.0-or-later.txt: src/ui/gpl-data.js,
// which sets App.ui.gplText to the whole text as one string, so the dialog
// shows it with nothing fetched. Run again if the licence file changes:
//   node scripts/make-gpl-data.js
// tests/unit/ui/about.test.js fails when the data is stale.
// REUSE-IgnoreStart
// (lines below mention licence tags as text, not as this file's licence)
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SOURCE = path.join(ROOT, 'LICENSES', 'GPL-3.0-or-later.txt');
const OUT = path.join(ROOT, 'src', 'ui', 'gpl-data.js');

function build(text) {
  const body = text.replace(/\r\n/g, '\n');
  return '// SPDX-License-Identifier: GPL-3.0-or-later\n' +
    '// The GNU General Public License, version 3, for the About screen\'s Read the\n' +
    '// licence. Made from LICENSES/GPL-3.0-or-later.txt by scripts/make-gpl-data.js:\n' +
    '// change the licence file and run that again, never this file.\n' +
    '\'use strict\';\n(function () {\n  var App = window.App = window.App || {};\n  var ui = App.ui = App.ui || {};\n' +
    '  ui.gplText = ' + JSON.stringify(body) + ';\n})();\n';
}

if (require.main === module) {
  fs.writeFileSync(OUT, build(fs.readFileSync(SOURCE, 'utf8')));
  console.log('licence text: ' + path.relative(ROOT, OUT));
}

module.exports = { build, SOURCE, OUT };
// REUSE-IgnoreEnd
