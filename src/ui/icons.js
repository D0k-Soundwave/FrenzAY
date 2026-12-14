// SPDX-License-Identifier: GPL-3.0-or-later
// The app's icons: one stroke set on a 16 x 16 grid, 1.6 px stroke, round
// caps and joins, drawn in the colour of the text around them
// (docs/design/tokens.md, section 5). No emoji, no pictures.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var SVG = 'http://www.w3.org/2000/svg';
  var F = ' fill="currentColor"';

  // name -> the shapes inside the 16 x 16 box.
  var ICONS = {
    undo: '<path d="M5 3 L2 6 L5 9 M2 6 H10 a3.5 3.5 0 0 1 0 7 H7"/>',
    redo: '<path d="M11 3 L14 6 L11 9 M14 6 H6 a3.5 3.5 0 0 0 0 7 H9"/>',
    stop: '<rect x="3.5" y="3.5" width="9" height="9" rx="1"' + F + '/>',
    play: '<path d="M4.5 2.5 L13 8 L4.5 13.5 Z"' + F + '/>',
    record: '<circle cx="8" cy="8" r="4.5"' + F + '/>',
    loop: '<path d="M2.5 8 a4 4 0 0 1 4-4 h6 M10.5 2 l2 2 -2 2 M13.5 8 a4 4 0 0 1 -4 4 h-6 M5.5 14 l-2 -2 2 -2"/>',
    follow: '<path d="M2 8 H11 M8 5 L11 8 L8 11 M13.5 3 V13"/>',
    chip: '<rect x="4" y="4" width="8" height="8" rx="1"/><path d="M6 2 V4 M10 2 V4 M6 12 V14 M10 12 V14 M2 6 H4 M2 10 H4 M12 6 H14 M12 10 H14"/>',
    search: '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5 L14 14"/>',
    plus: '<path d="M8 3 V13 M3 8 H13"/>',
    minus: '<path d="M3 8 H13"/>',
    close: '<path d="M4 4 L12 12 M12 4 L4 12"/>',
    more: '<circle cx="4" cy="8" r="1.1"' + F + '/><circle cx="8" cy="8" r="1.1"' + F + '/><circle cx="12" cy="8" r="1.1"' + F + '/>',
    menu: '<path d="M2.5 4 H13.5 M2.5 8 H13.5 M2.5 12 H13.5"/>',
    left: '<path d="M10 4 L6 8 L10 12"/>',
    right: '<path d="M6 4 L10 8 L6 12"/>',
    'loop-start': '<path d="M5 3 H3 V13 H5"/><path d="M7.5 5 L12 8 L7.5 11 Z"' + F + '/>',
    'loop-end': '<path d="M11 3 H13 V13 H11"/><path d="M8.5 5 L4 8 L8.5 11 Z"' + F + '/>',
    'arrow-left': '<path d="M13 8 H3 M7 4 L3 8 L7 12"/>',
    'arrow-right': '<path d="M3 8 H13 M9 4 L13 8 L9 12"/>',
    down: '<path d="M4 6 L8 10 L12 6"/>',
    up: '<path d="M4 10 L8 6 L12 10"/>',
    mute: '<path d="M2.5 6 H5 L8.5 3 V13 L5 10 H2.5 Z M11 6 L14 10 M14 6 L11 10"/>',
    solo: '<path d="M3 10 V8 a5 5 0 0 1 10 0 V10"/><rect x="2.5" y="9.5" width="3" height="4" rx="1"/><rect x="10.5" y="9.5" width="3" height="4" rx="1"/>',
    history: '<path d="M2.5 8 a5.5 5.5 0 1 0 1.6-3.9"/><path d="M2.5 2.5 V5 H5"/><path d="M8 5 V8 L10 9.5"/>',
    tick: '<path d="M3 8.5 L6.5 12 L13 4.5"/>',
    warn: '<path d="M8 2.5 L14 13 H2 Z"/><path d="M8 6.5 V9.5 M8 11.2 V11.4"/>',
    folder: '<path d="M2 4.5 H6.5 L8 6 H14 V12.5 H2 Z"/>',
    mixer: '<path d="M4 2.5 V13.5 M8 2.5 V13.5 M12 2.5 V13.5"/><rect x="2.5" y="8" width="3" height="2"' + F + '/><rect x="6.5" y="4.5" width="3" height="2"' + F + '/><rect x="10.5" y="10" width="3" height="2"' + F + '/>',
    keyboard: '<rect x="1.5" y="4" width="13" height="8" rx="1.5"/><path d="M4 7 H4.2 M7 7 H7.2 M10 7 H10.2 M12 7 H12.2 M5 9.5 H11"/>',
    // The seven stages
    write: '<path d="M6 12 V3.5 L13 2 V10.5"/><circle cx="4.5" cy="12" r="1.6"/><circle cx="11.5" cy="10.5" r="1.6"/>',
    sound: '<path d="M1.5 8 H3.5 V4 H6.5 V12 H9.5 V4 H12.5 V8 H14.5"/>',
    chords: '<path d="M3 12 H13 M3 8 H13 M3 4 H13"/><circle cx="5" cy="12" r="1.3"' + F + '/><circle cx="8" cy="8" r="1.3"' + F + '/><circle cx="11" cy="4" r="1.3"' + F + '/>',
    arrange: '<path d="M2 4 H9 M2 8 H14 M2 12 H7"/>',
    convert: '<path d="M2.5 5 H12 L9.5 2.5 M13.5 11 H4 L6.5 13.5"/>',
    polish: '<path d="M8 2 V6 M8 10 V14 M2 8 H6 M10 8 H14 M4 4 L5.8 5.8 M10.2 10.2 L12 12 M12 4 L10.2 5.8 M5.8 10.2 L4 12"/>',
    export: '<path d="M8 2.5 V10 M5 5.5 L8 2.5 L11 5.5 M3 10.5 V13.5 H13 V10.5"/>',
    wand: '<path d="M3 13 L10 6 M10 2.5 V4.5 M13 5.5 H11 M12 3.5 L11 4.5 M6 3 V4.5 M5 3.8 H7"/>',
    download: '<path d="M8 2.5 V10 M5 7.5 L8 10.5 L11 7.5 M3 11 V13.5 H13 V11"/>',
    lock: '<rect x="3.5" y="7" width="9" height="6.5" rx="1.2"/><path d="M5.5 7 V5 a2.5 2.5 0 0 1 5 0 V7"/>',
    eye: '<path d="M1.5 8 C3.5 4.5 5.5 3.5 8 3.5 C10.5 3.5 12.5 4.5 14.5 8 C12.5 11.5 10.5 12.5 8 12.5 C5.5 12.5 3.5 11.5 1.5 8 Z"/><circle cx="8" cy="8" r="2"/>',
    // The roll's tools (board desktop-19): a pencil to draw, a dashed box to select.
    pencil: '<path d="M3 13 L3.6 10.4 L10.8 3.2 a1.3 1.3 0 0 1 1.9 0 l0.1 0.1 a1.3 1.3 0 0 1 0 1.9 L5.6 12.4 Z M9.6 4.4 L11.6 6.4"/>',
    // Help and guides, in command search.
    info: '<circle cx="8" cy="8" r="6"/><path d="M8 7.2 V11.2 M8 4.8 V5.2"/>',
    line: '<path d="M3 13 L13 3"/><circle cx="3" cy="13" r="1.1"' + F + '/><circle cx="13" cy="3" r="1.1"' + F + '/>',
    // A rubber: a block tipped on its side, its rubbing end marked, over the line it rubs out on.
    rubber: '<path d="M6.2 12.5 L2.6 8.9 a1 1 0 0 1 0-1.4 L7.9 2.2 a1 1 0 0 1 1.4 0 L13.4 6.3 a1 1 0 0 1 0 1.4 L8.6 12.5 Z M5.1 5 L10.6 10.5 M6.2 12.5 H13.5"/>',
    select: '<path d="M3 5 V3 H5 M7 3 H9 M11 3 H13 V5 M13 7 V9 M13 11 V13 H11 M9 13 H7 M5 13 H3 V11 M3 9 V7"/>',
    // An imported song's drum hit and a note's effect (imported-songs.md 4.2 and 4.5).
    drum: '<ellipse cx="8" cy="5" rx="5.5" ry="2"/><path d="M2.5 5 V11 C2.5 12.1 5 13 8 13 C11 13 13.5 12.1 13.5 11 V5"/>',
    // The phone's chords sheet: its button, Choose, Copy and Paste (boards phone-42 to 44).
    'chord-sheet': '<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M2 9 H14 M6 9 V13 M10 9 V13"/>',
    choose: '<rect x="2" y="2.5" width="5" height="5" rx="1"/><rect x="9" y="2.5" width="5" height="5" rx="1"/><path d="M3.2 12 L4.6 13.4 L7 11"/><rect x="9" y="9.5" width="5" height="5" rx="1"/>',
    copy: '<rect x="5" y="5" width="8.5" height="8.5" rx="1.2"/><path d="M3 10.5 V3.5 a1 1 0 0 1 1 -1 H10.5"/>',
    paste: '<rect x="3" y="3.5" width="10" height="10" rx="1.2"/><path d="M6 3.5 V2.5 H10 V3.5 M5.5 8 H10.5 M5.5 10.5 H9"/>',
    // The phone's pages (boards phone-204, phone-302).
    swap: '<path d="M2.5 5.5 H12.5 M10 3 L12.5 5.5 L10 8 M13.5 10.5 H3.5 M6 8 L3.5 10.5 L6 13"/>',
    clock: '<circle cx="8" cy="8" r="5.5"/><path d="M8 4.5 V8 L10.5 9.5"/>',
    file: '<path d="M4 2.5 H9 L12 5.5 V13.5 H4 Z M9 2.5 V5.5 H12"/>',
    link: '<path d="M6.5 9.5 a2.5 2.5 0 0 0 3.5 0 l2 -2 a2.5 2.5 0 0 0 -3.5 -3.5 l-0.8 0.8 M9.5 6.5 a2.5 2.5 0 0 0 -3.5 0 l-2 2 a2.5 2.5 0 0 0 3.5 3.5 l0.8 -0.8"/>',
    star: '<path d="M8 2.5 L9.7 6.2 L13.7 6.6 L10.7 9.2 L11.6 13.2 L8 11.1 L4.4 13.2 L5.3 9.2 L2.3 6.6 L6.3 6.2 Z"/>',
    grid: '<rect x="3" y="3" width="4" height="4" rx="0.8"/><rect x="9" y="3" width="4" height="4" rx="0.8"/><rect x="3" y="9" width="4" height="4" rx="0.8"/><rect x="9" y="9" width="4" height="4" rx="0.8"/>',
    sliders: '<path d="M2.5 4.5 H13.5 M2.5 8 H13.5 M2.5 11.5 H13.5"/><circle cx="10" cy="4.5" r="1.4"/><circle cx="5.5" cy="8" r="1.4"/><circle cx="9" cy="11.5" r="1.4"/>',
    help: '<circle cx="8" cy="8" r="5.5"/><path d="M6.3 6.4 a1.8 1.8 0 1 1 2.6 1.6 c-0.6 0.4 -0.9 0.8 -0.9 1.5 M8 11.3 V11.4"/>',
    trash: '<path d="M3 4.5 H13 M6 4.5 V3 H10 V4.5 M4.5 4.5 L5.2 13.5 H10.8 L11.5 4.5 M7 7 V11 M9 7 V11"/>',
    wave: '<path d="M1.5 8 C3 4 4.5 4 6 8 C7.5 12 9 12 10.5 8 C12 4 13.5 4 14.5 8"/>'
  };

  // An icon as an element. size: 12, 14, 16, 18 or 28 (default 16).
  function icon(doc, name, size) {
    if (!ICONS[name]) throw new RangeError('no icon called ' + name);
    var px = size || 16;
    var svg = doc.createElementNS(SVG, 'svg');
    svg.setAttribute('width', px);
    svg.setAttribute('height', px);
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.6');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'icon');
    // The shapes are fixed text from the table above, never user data.
    svg.innerHTML = ICONS[name];
    return svg;
  }

  // The app's mark: a square wave in a rounded box.
  function logo(doc, size) {
    var svg = doc.createElementNS(SVG, 'svg');
    svg.setAttribute('width', size || 22);
    svg.setAttribute('height', size || 22);
    svg.setAttribute('viewBox', '0 0 28 28');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'logo');
    svg.innerHTML = '<rect class="logo-box" x="1" y="1" width="26" height="26" rx="6" stroke-width="2"/>' +
      '<path class="logo-wave" d="M5 18 H9 V10 H14 V18 H19 V10 H23" fill="none" stroke-width="2.2" stroke-linejoin="round"/>';
    return svg;
  }

  ui.ICON_NAMES = Object.freeze(Object.keys(ICONS));
  ui.icon = icon;
  ui.logo = logo;
})();
