// SPDX-License-Identifier: GPL-3.0-or-later
// The About screen's wording (docs/design/about.md; the words are help text
// AQ's), in English. Loaded with the About group on first use (NFR-008).
// {app} is the name from the identity file.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    'about.title': 'About {app}',
    'about.version': 'Version {version} · {date}',
    'about.version.undated': 'Version {version}',
    'about.tagline': 'Music for the ZX Spectrum\'s sound chip, free and open for everyone.',
    'about.made-by': 'Made by {name} (Raww Arse)',
    'about.made-by.name': 'D0k',
    'about.yours': 'Your music is yours. Files you export hold only your music and {app}\'s own player, which you may use for anything, with no credit needed.',
    'about.licence': '{app} is free software under the GNU General Public License, version 3 or later. You may use it, change it and share it.',
    'about.read-licence': 'Read the licence',
    'about.source': 'Source code',
    'about.built-with': 'Built with',
    'about.licence-text': 'Licence text',
    'about.thanks': 'Thanks',
    'about.thanks-to': 'With thanks, respect and love to Agent-X, LaesQ, oRs, Yerzmyey and Gasman – you guys are the greatest!',
    'about.close': 'Close',
    'about.back': 'Back',
    'about.licence-of': '{name}: licence text',
    'about.gpl-name': 'GNU General Public License, version 3',
    'about.failed': "The About screen couldn't open: {reason}"
  });
})();
