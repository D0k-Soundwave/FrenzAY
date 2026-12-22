// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-002, NFR-007, UIX-009. The pattern grid's rules apart from the
// page: cell text, the cursor, note keys, changing a cell; and the text
// table, the store and the icons the frame is built from.
'use strict';
const { describe, it, expect, load, gridOf } = require('../../helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const App = load('src/ui/frame.js');
load('src/ui/tracker-model.js');
const { tracker, t, hasString, createStore, layoutFor, THEMES, ICON_NAMES } = App.ui;
const { createSong, validateSong } = App.core;

describe('how a cell is written', () => {
  it('note names: 60 is C-4, 69 is A-4, sharps take the place of the dash, off is R--', () => {
    expect(tracker.noteName(60)).toBe('C-4');
    expect(tracker.noteName(69)).toBe('A-4');
    expect(tracker.noteName(61)).toBe('C#4');
    expect(tracker.noteName(21)).toBe('A-0');
    expect(tracker.noteName(119)).toBe('B-8');
    expect(tracker.noteName('off')).toBe('R--');
  });

  // The approved Pro grid (docs/design/pro-grid.md) numbers instruments
  // from 01, one more than the song model's number, and gives a cell six
  // parts. These tests were written for four parts and numbers from 00.
  it('instrument is two hex digits, numbered from 01; volume is one', () => {
    expect(tracker.cellText({ note: 69, sample: 0, volume: 13 })).toEqual({ note: 'A-4', instrument: '01', envelope: '', ornament: '', volume: 'D', effect: '' });
    expect(tracker.cellText({ sample: 30 }).instrument).toBe('1F');
    expect(tracker.cellText({ volume: 15 }).volume).toBe('F');
    expect(tracker.hex(7, 2)).toBe('07');
    expect(tracker.hex(255, 2)).toBe('FF');
  });

  it('nothing there is six empty texts', () => {
    expect(tracker.cellText(null)).toEqual({ note: '', instrument: '', envelope: '', ornament: '', volume: '', effect: '' });
    expect(tracker.cellText({ noise: 4 }).effect).toBe('');
    expect(tracker.FIELDS).toEqual(['note', 'instrument', 'envelope', 'ornament', 'volume', 'effect']);
  });

  it('the design\'s example row: C-4 01 E 2 F 1105', () => {
    const cell = { note: 60, sample: 0, envelope: { shape: 14, period: 252 }, ornament: 2, volume: 15, effects: [{ type: 'slide', delay: 1, step: -5 }] };
    expect(tracker.FIELDS.map((f) => tracker.cellText(cell)[f]).join(' ')).toBe('C-4 01 E 2 F 1105');
  });

  it('the envelope column is the shape, 1 to E, and F for off; the ornament column 0 to F', () => {
    expect(tracker.cellText({ envelope: { shape: 1, period: 9 } }).envelope).toBe('1');
    expect(tracker.cellText({ envelope: { shape: 12, period: 200 } }).envelope).toBe('C');
    expect(tracker.cellText({ envelope: 'off' }).envelope).toBe('F');
    expect(tracker.cellText({ ornament: 0 }).ornament).toBe('0');
    expect(tracker.cellText({ ornament: 15 }).ornament).toBe('F');
    expect(tracker.cellText({ ornament: 16 }).ornament).toBe('+');                  // too large for its place
    // The envelope is its own column now, not an effect.
    expect(tracker.cellText({ envelope: { shape: 8, period: 1 } }).effect).toBe('');
  });

  it('the effect column is four characters: the number, then x, y and z', () => {
    const fx = (e) => tracker.cellText({ effects: [e] }).effect;
    expect(fx({ type: 'slide', delay: 1, step: -5 })).toBe('1105');                 // pitch rises
    expect(fx({ type: 'slide', delay: 2, step: 0x1f })).toBe('221F');
    expect(fx({ type: 'portamento', delay: 1, step: 4 })).toBe('3104');
    expect(fx({ type: 'portamento', delay: 1, step: -4 })).toBe('3104');
    expect(fx({ type: 'samplePosition', line: 6 })).toBe('4.06');
    expect(fx({ type: 'ornamentPosition', step: 0x1a })).toBe('5.1A');
    expect(fx({ type: 'onOff', on: 3, off: 2 })).toBe('6.32');
    expect(fx({ type: 'envelopeSlide', delay: 1, step: 16 })).toBe('9110');         // the period rises
    expect(fx({ type: 'envelopeSlide', delay: 1, step: -16 })).toBe('A110');
    expect(fx({ type: 'speed', frames: 6 })).toBe('B.06');
    expect(tracker.EMPTY.effect).toBe('····');
  });

  it('a value too large for its place shows +, and a second effect shows + after the first', () => {
    const fx = (e) => tracker.cellText({ effects: [e] }).effect;
    expect(fx({ type: 'slide', delay: 1, step: -300 })).toBe('11++');               // a step above FF
    expect(fx({ type: 'slide', delay: 20, step: 4 })).toBe('2+04');                 // a delay above F
    expect(fx({ type: 'onOff', on: 3, off: 20 })).toBe('6.3+');
    expect(tracker.cellText({ effects: [{ type: 'speed', frames: 6 }, { type: 'slide', delay: 1, step: 2 }] }).effect).toBe('B.06+');
  });

  // The row's own columns were the period and the noise; the event marker
  // joined them on 25 November 2026 (boards desktop-29 and desktop-30), so
  // each row's text now also holds `event`, empty on these rows, which
  // have no marker. The period and noise values checked are unchanged.
  it('the row\'s own columns show the last channel, A then B then C, that sets each; + when more than one does', () => {
    const pattern = { rows: 4, channels: [[null, null, null, null], [null, null, null, null], [null, null, null, null]] };
    expect(tracker.rowText(pattern, 0)).toEqual({ period: '', noise: '', event: '' });
    pattern.channels[1][0] = { note: 45, envelope: { shape: 12, period: 0xfc } };
    pattern.channels[2][0] = { noise: 2 };
    expect(tracker.rowText(pattern, 0)).toEqual({ period: '00FC', noise: '02', event: '' });
    pattern.channels[0][1] = { envelope: { shape: 8, period: 0x1234 }, noise: 0x1f };
    pattern.channels[2][1] = { envelope: { shape: 10, period: 0xd4 }, noise: 8 };
    expect(tracker.rowText(pattern, 1)).toEqual({ period: '00D4+', noise: '08+', event: '' });
    // Switching the envelope off sets no period.
    pattern.channels[0][2] = { envelope: 'off' };
    expect(tracker.rowText(pattern, 2)).toEqual({ period: '', noise: '', event: '' });
    expect(tracker.EMPTY.period + ' ' + tracker.EMPTY.noise).toBe('···· ··');
  });

  it('the per-channel list of a row (pro-grid.md section 5, inspector.row-shared): each channel that sets one, A then B then C, with its value', () => {
    const pattern = { rows: 4, channels: [[null, null, null, null], [null, null, null, null], [null, null, null, null]] };
    expect(tracker.rowShared(pattern, 0)).toEqual({ envelope: [], noise: [] });
    pattern.channels[0][1] = { note: 60, envelope: { shape: 8, period: 0x1234 }, noise: 0x1f };
    pattern.channels[1][1] = { note: 45, envelope: 'off' };            // off sets no envelope
    pattern.channels[2][1] = { envelope: { shape: 10, period: 0xd4 }, noise: 8 };
    expect(tracker.rowShared(pattern, 1)).toEqual({
      envelope: [{ channel: 0, text: '8 · 1234' }, { channel: 2, text: 'A · 00D4' }],
      noise: [{ channel: 0, text: '1F' }, { channel: 2, text: '08' }]
    });
    pattern.channels[1][2] = { noise: 3 };
    expect(tracker.rowShared(pattern, 2)).toEqual({ envelope: [], noise: [{ channel: 1, text: '03' }] });
    expect(t('inspector.row-shared', { kind: t('inspector.row-shared.envelope') })).toBe('On this row · envelope');
    expect(t('inspector.row-shared', { kind: t('inspector.row-shared.noise') })).toBe('On this row · noise');
    // The design wording (help text C.6) replaces the stand-ins.
    expect(hasString('placeholder.row-shared.envelope')).toBe(false);
    expect(hasString('placeholder.row-shared.noise')).toBe(false);
  });

  it('beat and bar rows', () => {
    expect([0, 1, 4, 8, 15, 16, 32].map((r) => tracker.rowKind(r, 4, 4))).toEqual(['bar', '', 'beat', 'beat', '', 'bar', 'bar']);
    expect([0, 3, 6, 9].map((r) => tracker.rowKind(r, 3, 3))).toEqual(['bar', 'beat', 'beat', 'bar']);
    expect(tracker.rowKind(4, undefined, undefined)).toBe('beat');
  });
});

describe('note keys', () => {
  it('Z to M is the chosen octave, with S D G H J the black keys', () => {
    expect('zsxdcvgbhnjm'.split('').map((k) => tracker.keyToNote(k, 4))).toEqual([60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71]);
  });

  it('Q to U is the octave above, with 2 3 5 6 7 the black keys', () => {
    expect('q2w3er5t6y7u'.split('').map((k) => tracker.keyToNote(k, 4))).toEqual([72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83]);
    expect(tracker.keyToNote('Q', 3)).toBe(60);
  });

  it('other keys, and notes outside A0 to B8, are not notes', () => {
    for (const k of ['a', 'f', 'k', '1', '4', ' ', 'Enter', 'F1', 'Shift']) expect(tracker.keyToNote(k, 4), k).toBe(null);
    expect(tracker.keyToNote('z', 0)).toBe(null);      // C-0 is below A0
    expect(tracker.keyToNote('n', 0)).toBe(21);        // A0
    expect(tracker.keyToNote('u', 7)).toBe(119);       // B8
    expect(tracker.keyToNote('z', 9)).toBe(null);
  });
});

describe('the cursor', () => {
  const size = { rows: 64, channels: 3 };
  const at = (row, channel, field) => ({ row, channel, field });

  it('moves a row at a time and stops at the top and bottom', () => {
    expect(tracker.moveCursor(at(5, 1, 'note'), 'down', size)).toEqual(at(6, 1, 'note'));
    expect(tracker.moveCursor(at(0, 1, 'note'), 'up', size)).toEqual(at(0, 1, 'note'));
    expect(tracker.moveCursor(at(63, 1, 'note'), 'down', size)).toEqual(at(63, 1, 'note'));
    expect(tracker.moveCursor(at(5, 1, 'note'), 'pageDown', size, 16).row).toBe(21);
    expect(tracker.moveCursor(at(60, 1, 'note'), 'pageDown', size, 16).row).toBe(63);
    expect(tracker.moveCursor(at(5, 1, 'note'), 'pageUp', size, 16).row).toBe(0);
    expect(tracker.moveCursor(at(5, 1, 'note'), 'home', size).row).toBe(0);
    expect(tracker.moveCursor(at(5, 1, 'note'), 'end', size).row).toBe(63);
  });

  it('left and right walk the six parts of a cell and on into the next channel', () => {
    expect(['note', 'instrument', 'envelope', 'ornament', 'volume'].map((f) => tracker.moveCursor(at(2, 0, f), 'right', size).field))
      .toEqual(['instrument', 'envelope', 'ornament', 'volume', 'effect']);
    expect(tracker.moveCursor(at(2, 0, 'note'), 'right', size).field).toBe('instrument');
    expect(tracker.moveCursor(at(2, 0, 'effect'), 'right', size)).toEqual(at(2, 1, 'note'));
    expect(tracker.moveCursor(at(2, 1, 'note'), 'left', size)).toEqual(at(2, 0, 'effect'));
    expect(tracker.moveCursor(at(2, 0, 'note'), 'left', size)).toEqual(at(2, 0, 'note'));
    expect(tracker.moveCursor(at(2, 2, 'effect'), 'right', size)).toEqual(at(2, 2, 'effect'));
  });

  it('left and right pass over the parts the columns switch has hidden', () => {
    expect(tracker.shownFields({ notes: true, volumes: true, effects: true })).toEqual(tracker.FIELDS);
    expect(tracker.shownFields({ notes: true, volumes: true, effects: false })).toEqual(['note', 'instrument', 'volume']);
    expect(tracker.shownFields({ notes: false, volumes: false, effects: false })).toEqual(['note', 'instrument']);    // notes are always shown
    const shown = tracker.shownFields({ notes: true, volumes: true, effects: false });
    expect(tracker.moveCursor(at(2, 0, 'instrument'), 'right', size, 16, shown).field).toBe('volume');
    expect(tracker.moveCursor(at(2, 0, 'volume'), 'right', size, 16, shown)).toEqual(at(2, 1, 'note'));
    expect(tracker.moveCursor(at(2, 1, 'note'), 'left', size, 16, shown)).toEqual(at(2, 0, 'volume'));
  });

  it('next and previous channel keep the part of the cell', () => {
    expect(tracker.moveCursor(at(2, 0, 'volume'), 'nextChannel', size)).toEqual(at(2, 1, 'volume'));
    expect(tracker.moveCursor(at(2, 2, 'volume'), 'nextChannel', size)).toEqual(at(2, 2, 'volume'));
    expect(tracker.moveCursor(at(2, 0, 'volume'), 'prevChannel', size)).toEqual(at(2, 0, 'volume'));
  });

  // The row's own columns were two, the period and the noise. The event
  // marker column (Ev) joins them after Ns, as the approved boards
  // desktop-29 and desktop-30 and game-extras.md section 3 show (25 November
  // 2026), so the columns shown with Effects on are now three. The walk
  // below over the first two is unchanged; the Ev walk has its own test.
  it('the row\'s own two columns sit left of channel A: left from A\'s note reaches the noise, then the period', () => {
    expect(tracker.shownWide({ notes: true, volumes: true, effects: true })).toEqual(['period', 'noise', 'event']);
    expect(tracker.shownWide({ notes: true, volumes: true, effects: false })).toEqual([]);
    const fields = tracker.FIELDS, wide = ['period', 'noise'];
    expect(tracker.moveCursor(at(2, 0, 'note'), 'left', size, 16, fields, wide)).toEqual(at(2, 0, 'noise'));
    expect(tracker.moveCursor(at(2, 0, 'noise'), 'left', size, 16, fields, wide)).toEqual(at(2, 0, 'period'));
    expect(tracker.moveCursor(at(2, 0, 'period'), 'left', size, 16, fields, wide)).toEqual(at(2, 0, 'period'));
    expect(tracker.moveCursor(at(2, 0, 'period'), 'right', size, 16, fields, wide)).toEqual(at(2, 0, 'noise'));
    expect(tracker.moveCursor(at(2, 0, 'noise'), 'right', size, 16, fields, wide)).toEqual(at(2, 0, 'note'));
    // Up and down keep the column; the next channel is channel A's note.
    expect(tracker.moveCursor(at(2, 0, 'noise'), 'down', size, 16, fields, wide)).toEqual(at(3, 0, 'noise'));
    expect(tracker.moveCursor(at(2, 0, 'period'), 'nextChannel', size, 16, fields, wide)).toEqual(at(2, 0, 'note'));
    expect(tracker.moveCursor(at(2, 0, 'period'), 'prevChannel', size, 16, fields, wide)).toEqual(at(2, 0, 'period'));
    // Hidden (Effects off): left stops at channel A's note, as before.
    expect(tracker.moveCursor(at(2, 0, 'note'), 'left', size, 16, ['note', 'instrument', 'volume'], [])).toEqual(at(2, 0, 'note'));
  });
});

describe('the event marker column, Ev (game-extras.md section 3, boards desktop-29 and desktop-30)', () => {
  const pattern = () => createSong({ rows: 8 }).patterns[0];
  const fields = tracker.FIELDS, wide = ['period', 'noise', 'event'];
  const size = { rows: 16, channels: 3 };
  const at = (row, channel, field) => ({ row, channel, field });

  it('Ev is the last of the row\'s own columns: left from A\'s note reaches it, then Ns, then Env', () => {
    expect(tracker.WIDE).toEqual(['period', 'noise', 'event']);
    expect(tracker.moveCursor(at(2, 0, 'note'), 'left', size, 16, fields, wide)).toEqual(at(2, 0, 'event'));
    expect(tracker.moveCursor(at(2, 0, 'event'), 'left', size, 16, fields, wide)).toEqual(at(2, 0, 'noise'));
    expect(tracker.moveCursor(at(2, 0, 'noise'), 'right', size, 16, fields, wide)).toEqual(at(2, 0, 'event'));
    expect(tracker.moveCursor(at(2, 0, 'event'), 'right', size, 16, fields, wide)).toEqual(at(2, 0, 'note'));
    expect(tracker.moveCursor(at(2, 0, 'event'), 'down', size, 16, fields, wide)).toEqual(at(3, 0, 'event'));
    expect(tracker.moveCursor(at(2, 0, 'event'), 'nextChannel', size, 16, fields, wide)).toEqual(at(2, 0, 'note'));
  });

  it('shows the row\'s marker as two hex digits, dots where there is none', () => {
    const p = pattern();
    p.events = [{ row: 0, value: 1 }, { row: 5, value: 0x0a }];
    expect(tracker.rowText(gridOf(p), 0).event).toBe('01');
    expect(tracker.rowText(gridOf(p), 5).event).toBe('0A');
    expect(tracker.rowText(gridOf(p), 1).event).toBe('');
    expect(tracker.rowText(gridOf(pattern()), 0).event).toBe('');
    expect(tracker.EMPTY.event).toBe('··');
  });

  it('typed like Ns: the old low digit moves up; 01 to FF; 00 stores nothing', () => {
    const p = pattern();
    expect(tracker.typeRowWide(gridOf(p), 3, 'event', '0')).toEqual({ changed: false });
    expect(p.events).toBe(undefined);
    expect(tracker.typeRowWide(gridOf(p), 3, 'event', '5')).toEqual({ changed: true });
    expect(p.events).toEqual([{ row: 3, value: 5 }]);
    tracker.typeRowWide(gridOf(p), 3, 'event', 'f');
    expect(tracker.rowText(gridOf(p), 3).event).toBe('5F');
    tracker.typeRowWide(gridOf(p), 3, 'event', 'A');
    expect(tracker.rowText(gridOf(p), 3).event).toBe('FA');
    tracker.typeRowWide(gridOf(p), 3, 'event', '0');
    expect(tracker.rowText(gridOf(p), 3).event).toBe('A0');
    expect(tracker.typeRowWide(gridOf(p), 3, 'event', 'x')).toBe(null);
    // Markers stay in row order, one a row, and the song model takes them.
    tracker.typeRowWide(gridOf(p), 1, 'event', '2');
    tracker.typeRowWide(gridOf(p), 7, 'event', '9');
    expect(p.events).toEqual([{ row: 1, value: 2 }, { row: 3, value: 0xa0 }, { row: 7, value: 9 }]);
    const s = createSong({ rows: 8 });
    s.patterns[0] = p;
    expect(validateSong(s).errors).toEqual([]);
    // Typing never touches a cell: a marker belongs to the whole row.
    expect(App.core.positionCells(p).every((list) => list.every((c) => c === null))).toBe(true);
  });

  it('Delete takes the marker off the row; with none left the pattern holds no list', () => {
    const p = pattern();
    p.events = [{ row: 2, value: 7 }, { row: 4, value: 8 }];
    expect(tracker.typeRowWide(gridOf(p), 2, 'event', 'Delete')).toEqual({ changed: true });
    expect(p.events).toEqual([{ row: 4, value: 8 }]);
    expect(tracker.typeRowWide(gridOf(p), 2, 'event', 'Delete')).toEqual({ changed: false });
    tracker.typeRowWide(gridOf(p), 4, 'event', 'Delete');
    expect('events' in p).toBe(false);
  });

  it('a row taken out or put in across every channel moves the markers with it; in one channel it does not', () => {
    const p = pattern();
    p.events = [{ row: 2, value: 7 }, { row: 7, value: 8 }];
    expect(tracker.insertRow(gridOf(p), [0, 1, 2], 1)).toBe(true);
    expect(p.events).toEqual([{ row: 3, value: 7 }]);                    // row 7's went past the end
    expect(tracker.deleteRow(gridOf(p), [0, 1, 2], 0)).toBe(true);
    expect(p.events).toEqual([{ row: 2, value: 7 }]);
    expect(tracker.deleteRow(gridOf(p), [0, 1, 2], 2)).toBe(true);
    expect('events' in p).toBe(false);
    p.events = [{ row: 2, value: 7 }];
    tracker.insertRow(gridOf(p), [0], 1);
    tracker.deleteRow(gridOf(p), [1], 0);
    expect(p.events).toEqual([{ row: 2, value: 7 }]);
  });

  // The row-wide head's name was a stand-in until help text worded it (25
  // November 2026, next to grid.event): now the final id, and the stand-in
  // is gone.
  it('its head is Ev, its hover help grid.event, and the row-wide head is named by tracker.head.row-wide as help text words it', () => {
    expect(t('tracker.head.event')).toBe('Ev');
    expect(t('tracker.head.event.label')).toBe('Event marker');
    expect(t('tracker.head.row-wide')).toBe('Envelope period, noise and event marker for the whole row');
    expect(hasString('placeholder.tracker.head.row-wide')).toBe(false);
    const src = readFileSync('src/ui/tracker.js', 'utf8');
    expect(src).toContain("'data-help': 'grid.event'");
    expect(src).toContain("t('tracker.head.row-wide')");
    expect(src).not.toContain('placeholder.tracker.head.row-wide');
  });
});

describe('typing in the row\'s own two columns (pro-grid.md section 4)', () => {
  const pattern = () => createSong({ rows: 8 }).patterns[0];
  const row = (p, r) => App.core.positionCells(p).map((list) => list[r]);

  it('a period changes the period of every cell on the row that has a shape, digit by digit from the right', () => {
    const p = pattern();
    p.channels['1A'][1] = { note: 60, envelope: { shape: 8, period: 0xfc } };
    p.channels['1B'][1] = { note: 48, envelope: 'off' };
    p.channels['1C'][1] = { note: 50, envelope: { shape: 10, period: 0xd4 } };
    // The shown value is C's (the last), so its digits move up.
    expect(tracker.typeRowWide(gridOf(p), 1, 'period', '1')).toEqual({ changed: true });
    expect(row(p, 1).map((c) => c.envelope)).toEqual([{ shape: 8, period: 0xd41 }, 'off', { shape: 10, period: 0xd41 }]);
    for (const k of ['2', '3', '4']) tracker.typeRowWide(gridOf(p), 1, 'period', k);
    expect(tracker.rowText(gridOf(p), 1).period).toBe('1234+');                       // still two channels with a shape
    expect(tracker.typeRowWide(gridOf(p), 1, 'period', 'F')).toEqual({ changed: true });
    expect(tracker.rowText(gridOf(p), 1).period).toBe('234F+');
    expect(tracker.typeRowWide(gridOf(p), 1, 'period', 'g')).toBe(null);
  });

  it('what the status bar says for a period on a row with no shape has its wording (help text Q.8, tracker.row.period-no-shape)', () => {
    expect(t('tracker.row.period-no-shape')).toBe('Give a channel an envelope shape on this row first.');
    expect(hasString('placeholder.row.period-no-shape')).toBe(false);
    expect(readFileSync('src/ui/tracker.js', 'utf8')).toContain("t('tracker.row.period-no-shape'");
  });

  it('a period on a row with no shape stores nothing and says why', () => {
    const p = pattern();
    p.channels['1A'][2] = { note: 60, envelope: 'off' };
    const before = JSON.stringify(p);
    expect(tracker.typeRowWide(gridOf(p), 2, 'period', '5')).toEqual({ changed: false, noShape: true });
    expect(tracker.typeRowWide(gridOf(p), 3, 'period', '5')).toEqual({ changed: false, noShape: true });
    expect(JSON.stringify(p)).toBe(before);
  });

  // pro-grid.md section 4 first sent typed noise to the first channel with
  // a note or noise only; on 21 November 2026 it changed to every channel
  // that has noise, so a typed digit cannot seem to do nothing.
  it('noise goes to every channel on the row with a noise value; if none, the first with a note; channel A if none', () => {
    let p = pattern();
    p.channels['1B'][0] = { note: 48 };
    p.channels['1C'][0] = { note: 50 };
    expect(tracker.typeRowWide(gridOf(p), 0, 'noise', '5')).toEqual({ changed: true });
    expect(row(p, 0)).toEqual([null, { note: 48, noise: 5 }, { note: 50 }]);
    p = pattern();
    p.channels['1A'][0] = { volume: 4 };
    p.channels['1C'][0] = { noise: 3 };
    tracker.typeRowWide(gridOf(p), 0, 'noise', '1');
    expect(row(p, 0)).toEqual([{ volume: 4 }, null, { noise: 1 }]);           // 31 is too large: 01
    p = pattern();
    tracker.typeRowWide(gridOf(p), 4, 'noise', 'a');
    expect(row(p, 4)).toEqual([{ noise: 10 }, null, null]);
    // Two channels with noise (an imported file): both take the value, made
    // from the one shown (the last), in one change.
    p = pattern();
    p.channels['1A'][0] = { note: 60, noise: 2 };
    p.channels['1B'][0] = { note: 48 };
    p.channels['1C'][0] = { noise: 1 };
    expect(tracker.typeRowWide(gridOf(p), 0, 'noise', 'a')).toEqual({ changed: true });
    expect(row(p, 0)).toEqual([{ note: 60, noise: 0x1a }, { note: 48 }, { noise: 0x1a }]);
    expect(tracker.rowText(gridOf(p), 0).noise).toBe('1A+');
  });

  it('noise is 00 to 1F: the old low digit moves up while that stays in range', () => {
    const p = pattern();
    tracker.typeRowWide(gridOf(p), 0, 'noise', '1');
    tracker.typeRowWide(gridOf(p), 0, 'noise', 'f');
    expect(tracker.rowText(gridOf(p), 0).noise).toBe('1F');
    tracker.typeRowWide(gridOf(p), 0, 'noise', '2');               // F2 is too large: 02
    expect(tracker.rowText(gridOf(p), 0).noise).toBe('02');
    tracker.typeRowWide(gridOf(p), 0, 'noise', '0');
    expect(tracker.rowText(gridOf(p), 0).noise).toBe('00');
    expect(tracker.typeRowWide(gridOf(p), 0, 'noise', 'x')).toBe(null);
  });

  // This test first said Delete in the period column did nothing; on 21
  // November 2026 pro-grid.md section 4 asked for it to remove the envelope.
  it('Delete in the noise column takes the noise off every channel of the row; in the period column, the envelope', () => {
    const p = pattern();
    p.channels['1A'][0] = { note: 60, noise: 2, envelope: { shape: 8, period: 9 } };
    p.channels['1C'][0] = { noise: 8 };
    expect(tracker.typeRowWide(gridOf(p), 0, 'noise', 'Delete')).toEqual({ changed: true });
    expect(row(p, 0)).toEqual([{ note: 60, envelope: { shape: 8, period: 9 } }, null, null]);
    expect(tracker.typeRowWide(gridOf(p), 0, 'noise', 'Delete')).toEqual({ changed: false });
    // Shape and period go from every channel that has them; a channel with
    // the envelope off sets no period and keeps its off.
    p.channels['1B'][0] = { note: 48, envelope: 'off' };
    p.channels['1C'][0] = { volume: 3, envelope: { shape: 10, period: 0xd4 } };
    expect(tracker.typeRowWide(gridOf(p), 0, 'period', 'Delete')).toEqual({ changed: true });
    expect(row(p, 0)).toEqual([{ note: 60 }, { note: 48, envelope: 'off' }, { volume: 3 }]);
    expect(tracker.rowText(gridOf(p), 0).period).toBe('');
    expect(tracker.typeRowWide(gridOf(p), 0, 'period', 'Delete')).toEqual({ changed: false });
  });
});

describe('typing in the effect part (pro-grid.md section 2)', () => {
  const text = (cell) => tracker.cellText(cell).effect;
  // Types keys one after another from a place, as the grid does, and gives
  // back the cell and the place reached.
  function typeAll(cell, place, keys) {
    for (const key of keys) {
      const result = tracker.typeEffect(cell, place, key);
      if (!result) continue;
      cell = Object.assign({}, cell, result.patch);
      place = result.place;
    }
    return { cell, place };
  }

  it('four keys one after another make the effect: the design\'s 1105, slide up every frame by 05', () => {
    const first = tracker.typeEffect(null, 0, '1');
    expect(first).toEqual({ patch: { effects: [{ type: 'slide', delay: 1, step: -1 }] }, place: 1 });
    expect(text(first.patch)).toBe('1101');
    const done = typeAll(null, 0, ['1', '1', '0', '5']);
    expect(text(done.cell)).toBe('1105');
    expect(done.cell.effects).toEqual([{ type: 'slide', delay: 1, step: -5 }]);
    expect(done.place).toBe(0);                                                      // the next key starts a new number
  });

  it('the thirteen numbers each make their effect; 0, E and F, and other keys, cannot be typed (pro-grid.md sections 2 and 6)', () => {
    const made = {};
    // A dot is a place not used: after 4, 5, 6 and B the next key is y.
    for (const n of ['1', '2', '3', '9', 'a']) made[n] = typeAll(null, 0, [n, '2', '3', '4']).cell;
    for (const n of ['4', '5', '6', 'b']) made[n] = typeAll(null, 0, [n, '3', '4']).cell;
    expect(text(made['1'])).toBe('1234');
    expect(made['1'].effects).toEqual([{ type: 'slide', delay: 2, step: -0x34 }]);
    expect(made['2'].effects).toEqual([{ type: 'slide', delay: 2, step: 0x34 }]);
    expect(made['3'].effects).toEqual([{ type: 'portamento', delay: 2, step: 0x34 }]);
    expect(text(made['4'])).toBe('4.34');
    expect(made['4'].effects).toEqual([{ type: 'samplePosition', line: 0x34 }]);
    expect(made['5'].effects).toEqual([{ type: 'ornamentPosition', step: 0x34 }]);
    expect(made['6'].effects).toEqual([{ type: 'onOff', on: 3, off: 4 }]);
    expect(made['9'].effects).toEqual([{ type: 'envelopeSlide', delay: 2, step: 0x34 }]);
    expect(made.a.effects).toEqual([{ type: 'envelopeSlide', delay: 2, step: -0x34 }]);
    expect(text(made.a)).toBe('A234');
    expect(made.b.effects).toEqual([{ type: 'speed', frames: 0x34 }]);
    for (const key of ['0', 'e', 'f', 'g', 'q', 'Enter']) expect(tracker.typeEffect(null, 0, key), key).toBe(null);
    expect(tracker.typeEffect(null, 0, 'B').patch.effects).toEqual([{ type: 'speed', frames: 1 }]);
    expect(tracker.typeEffect(null, 0, '4').place).toBe(2);
    expect(tracker.typeEffect({ effects: [{ type: 'speed', frames: 6 }] }, 2, 'g')).toBe(null);
    // Every effect made is one the song model accepts.
    const song = createSong({ rows: 16 });
    Object.values(made).forEach((cell, i) => { song.patterns[0].channels['1A'][i] = cell; });
    expect(validateSong(song)).toEqual({ ok: true, errors: [] });
  });

  it('a speed of 00 is not a speed: the key that would make it does nothing', () => {
    const cell = { effects: [{ type: 'speed', frames: 1 }] };
    const y = tracker.typeEffect(cell, 2, '0');
    expect(text(y.patch)).toBe('B.01');
    expect(tracker.typeEffect(y.patch, 3, '0')).toBe(null);
  });

  it('a new number over an effect keeps the digits shown where its places are used', () => {
    let cell = { note: 60, effects: [{ type: 'slide', delay: 1, step: -5 }] };
    const over = (n) => { cell = Object.assign({}, cell, tracker.typeEffect(cell, 0, n).patch); return text(cell); };
    expect(over('2')).toBe('2105');
    expect(over('a')).toBe('A105');
    expect(over('3')).toBe('3105');
    expect(over('4')).toBe('4.05');
    expect(over('6')).toBe('6.05');
    expect(over('9')).toBe('9105');                                                  // x was not used: it starts at 1
    expect(cell.note).toBe(60);
  });

  it('with more than one effect the first is typed over and the others kept', () => {
    const cell = { effects: [{ type: 'speed', frames: 6 }, { type: 'slide', delay: 1, step: 2 }] };
    const result = tracker.typeEffect(cell, 0, '5');
    expect(result.patch.effects).toEqual([{ type: 'ornamentPosition', step: 6 }, { type: 'slide', delay: 1, step: 2 }]);
    expect(text(result.patch)).toBe('5.06+');
  });

  it('a value too large for its place is typed over: + places start again from the digit typed', () => {
    let done = typeAll({ effects: [{ type: 'slide', delay: 20, step: -300 }] }, 1, ['2']);
    expect(text(done.cell)).toBe('12++');
    done = typeAll(done.cell, done.place, ['3']);
    expect(done.cell.effects).toEqual([{ type: 'slide', delay: 2, step: -0x30 }]);
    done = typeAll(done.cell, done.place, ['4']);
    expect(text(done.cell)).toBe('1234');
    done = typeAll({ effects: [{ type: 'onOff', on: 3, off: 20 }] }, 3, ['7']);
    expect(text(done.cell)).toBe('6.37');
  });

  it('a digit after the number with no effect in the cell starts a new one', () => {
    expect(tracker.typeEffect(null, 2, '1').patch.effects).toEqual([{ type: 'slide', delay: 1, step: -1 }]);
    expect(tracker.typeEffect({ note: 60 }, 3, '0')).toBe(null);
  });

  it('7, 8, C and D make the moves: x frames per step (1 to F), yz the depth or the move, .00 stopping (pro-grid.md section 6)', () => {
    const made = {};
    for (const n of ['7', '8', 'c', 'd']) made[n] = typeAll(null, 0, [n, '2', '3', '4']).cell;
    expect(made['7'].effects).toEqual([{ type: 'vibrato', frames: 2, depth: 0x34 }]);
    expect(made['8'].effects).toEqual([{ type: 'buzzVibrato', frames: 2, depth: 0x34 }]);
    expect(made.c.effects).toEqual([{ type: 'move', frames: 2, move: 0x34 }]);
    expect(made.d.effects).toEqual([{ type: 'buzzMove', frames: 2, move: 0x34 }]);
    expect(text(made['7'])).toBe('7234');
    expect(text(made['8'])).toBe('8234');
    expect(text(made.c)).toBe('C234');
    expect(text(made.d)).toBe('D234');
    expect(tracker.typeEffect(null, 0, 'C').place).toBe(1);
    // x is frames per step: 0 is not a number of frames; .00 stops.
    expect(tracker.typeEffect(made['7'], 1, '0')).toBe(null);
    expect(typeAll(made.c, 2, ['0', '0']).cell.effects).toEqual([{ type: 'move', frames: 2, move: 0 }]);
    // Over an effect whose x is 0 or whose yz is too large for a byte, x and yz start again at 1.
    expect(tracker.typeEffect({ effects: [{ type: 'slide', delay: 0, step: -5 }] }, 0, '7').patch.effects).toEqual([{ type: 'vibrato', frames: 1, depth: 5 }]);
    expect(tracker.typeEffect({ effects: [{ type: 'slide', delay: 3, step: -300 }] }, 0, 'd').patch.effects).toEqual([{ type: 'buzzMove', frames: 3, move: 1 }]);
    expect(tracker.typeEffect({ effects: [{ type: 'speed', frames: 6 }] }, 0, '8').patch.effects).toEqual([{ type: 'buzzVibrato', frames: 1, depth: 6 }]);
    // Given the song's Moves list, C and D name only a move it holds.
    expect(tracker.typeEffect(null, 0, 'c', { moves: 0 })).toBe(null);
    expect(tracker.typeEffect(null, 0, 'd', { moves: 0 })).toBe(null);
    expect(tracker.typeEffect(null, 0, 'c', { moves: 1 }).patch.effects).toEqual([{ type: 'move', frames: 1, move: 1 }]);
    expect(tracker.typeEffect(made.c, 2, '1', { moves: 0x13 })).toBe(null);
    expect(tracker.typeEffect(made.c, 2, '1', { moves: 0x14 }).patch.effects).toEqual([{ type: 'move', frames: 2, move: 0x14 }]);
    expect(tracker.typeEffect(null, 0, '7', { moves: 0 }).patch.effects).toEqual([{ type: 'vibrato', frames: 1, depth: 1 }]);
    // C or D typed over another effect: a kept yz the list does not hold starts again at 01.
    expect(tracker.typeEffect(made['7'], 0, 'c', { moves: 2 }).patch.effects).toEqual([{ type: 'move', frames: 2, move: 1 }]);
    expect(tracker.typeEffect({ effects: [{ type: 'vibrato', frames: 2, depth: 2 }] }, 0, 'd', { moves: 2 }).patch.effects).toEqual([{ type: 'buzzMove', frames: 2, move: 2 }]);
    // Every effect made is one the song model accepts, with moves enough.
    const song = createSong({ rows: 16 });
    song.moves = [];
    for (let i = 0; i < 0x34; i++) song.moves.push({ name: '', steps: [i], loop: 0 });
    Object.values(made).forEach((cell, i) => { song.patterns[0].channels['1A'][i] = cell; });
    expect(validateSong(song)).toEqual({ ok: true, errors: [] });
  });
});

describe('typing into a cell', () => {
  const context = { octave: 4, cell: null, samples: 3 };

  it('in the note part: a note key, A for a stop, K or Delete to take the note away', () => {
    expect(tracker.keyToPatch('note', 'q', context)).toEqual({ note: 72 });
    expect(tracker.keyToPatch('note', 'a', context)).toEqual({ note: 'off' });
    expect(tracker.keyToPatch('note', 'Delete', context)).toEqual({ note: null });
    expect(tracker.keyToPatch('note', 'k', context)).toEqual({ note: null });
    expect(tracker.keyToPatch('note', 'l', context)).toBe(null);
    expect(tracker.keyToPatch('note', 'Escape', context)).toBe(null);
  });

  it('in the volume part: 1 to F', () => {
    expect(tracker.keyToPatch('volume', 'f', context)).toEqual({ volume: 15 });
    expect(tracker.keyToPatch('volume', '1', context)).toEqual({ volume: 1 });
    expect(tracker.keyToPatch('volume', '0', context)).toBe(null);
    expect(tracker.keyToPatch('volume', 'g', context)).toBe(null);
    expect(tracker.keyToPatch('volume', 'Delete', context)).toEqual({ volume: null });
  });

  // The number typed is the number shown, which starts at 01 (the song
  // model's own numbers start at 0). This test was written for numbers from 00.
  it('in the instrument part: hex digits as shown, from 01, only for instruments the song has', () => {
    expect(tracker.keyToPatch('instrument', '1', context)).toEqual({ sample: 0 });
    expect(tracker.keyToPatch('instrument', '3', context)).toEqual({ sample: 2 });
    expect(tracker.keyToPatch('instrument', '4', context)).toBe(null);
    expect(tracker.keyToPatch('instrument', '0', context)).toBe(null);               // there is no instrument 00
    const many = { octave: 4, cell: { sample: 0 }, samples: 32 };                    // shown as 01; the song has 01 to 20
    expect(tracker.keyToPatch('instrument', 'f', many)).toEqual({ sample: 0x1e });   // 1F
    expect(tracker.keyToPatch('instrument', 'f', { ...many, cell: { sample: 2 } })).toEqual({ sample: 14 });   // 3F is not there; 0F is
    expect(tracker.keyToPatch('instrument', '0', { ...many, cell: { sample: 1 } })).toEqual({ sample: 31 });   // 20, the last
  });

  // This test once said the envelope, ornament and effect parts were not
  // typed in. They are now; digits in the effect part go through
  // typeEffect, which keeps the place typed (above), not keyToPatch.
  // This test once said Delete cleared the effect part whole. pro-grid.md
  // section 5 (21 November 2026): Delete removes the first effect only.
  it('keyToPatch leaves effect digits to typeEffect; Delete clears each part, the first effect only', () => {
    expect(tracker.TYPED).toEqual(tracker.FIELDS);
    for (const key of ['1', 'e', 'f', 'z']) expect(tracker.keyToPatch('effect', key, context), 'effect ' + key).toBe(null);
    expect(tracker.keyToPatch('envelope', 'Delete', context)).toEqual({ envelope: null });
    expect(tracker.keyToPatch('ornament', 'Delete', context)).toEqual({ ornament: null });
    expect(tracker.keyToPatch('effect', 'Delete', context)).toEqual({ effects: null });
  });

  it('Delete on the effect part removes the first effect only: the next one then shows (pro-grid.md section 5)', () => {
    const slide = { type: 'slide', delay: 1, step: 2 };
    const speed = { type: 'speed', frames: 6 };
    const onOff = { type: 'onOff', on: 1, off: 2 };
    expect(tracker.keyToPatch('effect', 'Delete', { ...context, cell: { effects: [slide] } })).toEqual({ effects: null });
    expect(tracker.keyToPatch('effect', 'Delete', { ...context, cell: { effects: [slide, speed] } })).toEqual({ effects: [speed] });
    expect(tracker.keyToPatch('effect', 'Delete', { ...context, cell: { effects: [slide, speed, onOff] } })).toEqual({ effects: [speed, onOff] });
    expect(tracker.keyToPatch('effect', 'Delete', { ...context, cell: { note: 60 } })).toEqual({ effects: null });
    // The cell given is not changed: the patch is a new list.
    const cell = { effects: [slide, speed] };
    tracker.keyToPatch('effect', 'Delete', { ...context, cell });
    expect(cell.effects).toEqual([slide, speed]);
    expect(tracker.cellText({ effects: [speed] }).effect).toBe('B.06');
  });

  it('in the envelope part: 1 to E is the shape, with the period given; F is "off"; 0 cannot be typed', () => {
    const at = { ...context, period: 0x1234 };
    expect(tracker.keyToPatch('envelope', '1', at)).toEqual({ envelope: { shape: 1, period: 0x1234 } });
    expect(tracker.keyToPatch('envelope', 'e', at)).toEqual({ envelope: { shape: 14, period: 0x1234 } });
    expect(tracker.keyToPatch('envelope', 'E', at)).toEqual({ envelope: { shape: 14, period: 0x1234 } });
    expect(tracker.keyToPatch('envelope', 'f', at)).toEqual({ envelope: 'off' });
    expect(tracker.keyToPatch('envelope', '0', at)).toBe(null);
    expect(tracker.keyToPatch('envelope', 'g', at)).toBe(null);
    // With no period given, 0000.
    expect(tracker.keyToPatch('envelope', '8', context)).toEqual({ envelope: { shape: 8, period: 0 } });
  });

  it('in the ornament part: 0 to F, 0 being none, only for ornaments the song has', () => {
    const three = { ...context, ornaments: 3 };
    expect(tracker.keyToPatch('ornament', '0', three)).toEqual({ ornament: 0 });
    expect(tracker.keyToPatch('ornament', '2', three)).toEqual({ ornament: 2 });
    expect(tracker.keyToPatch('ornament', '3', three)).toBe(null);
    expect(tracker.keyToPatch('ornament', 'q', three)).toBe(null);
    const all = { ...context, ornaments: 16 };
    expect(tracker.keyToPatch('ornament', 'f', all)).toEqual({ ornament: 15 });
    // With no count given, only the empty ornament, 0.
    expect(tracker.keyToPatch('ornament', '0', context)).toEqual({ ornament: 0 });
    expect(tracker.keyToPatch('ornament', '1', context)).toBe(null);
  });

  it('the period a typed envelope shape takes: the row\'s own, else the last above it in the pattern, else 0000', () => {
    const song = createSong({ rows: 8 });
    const p = song.patterns[0];
    expect(tracker.envelopePeriodAt(gridOf(p), 5)).toBe(0);
    p.channels['1A'][1] = { envelope: { shape: 8, period: 0x100 } };
    p.channels['1C'][1] = { envelope: { shape: 10, period: 0x200 } };      // two on one row: C is shown, so C's
    p.channels['1B'][3] = { envelope: 'off' };                              // off sets no period
    expect(tracker.envelopePeriodAt(gridOf(p), 0)).toBe(0);
    expect(tracker.envelopePeriodAt(gridOf(p), 1)).toBe(0x200);
    expect(tracker.envelopePeriodAt(gridOf(p), 5)).toBe(0x200);
    p.channels['1B'][4] = { envelope: { shape: 12, period: 0x300 } };
    expect(tracker.envelopePeriodAt(gridOf(p), 4)).toBe(0x300);
    expect(tracker.envelopePeriodAt(gridOf(p), 7)).toBe(0x300);
    expect(tracker.envelopePeriodAt(gridOf(p), 3)).toBe(0x200);
  });

  it('editCell changes the song, keeps other parts, and leaves null where a cell empties', () => {
    const song = createSong({ rows: 8 });
    const p = song.patterns[0];
    expect(tracker.editCell(gridOf(p), 0, 2, { note: 60, sample: 0 })).toBe(true);
    expect(p.channels['1A'][2]).toEqual({ note: 60, sample: 0 });
    expect(tracker.editCell(gridOf(p), 0, 2, { volume: 9 })).toBe(true);
    expect(p.channels['1A'][2]).toEqual({ note: 60, sample: 0, volume: 9 });
    expect(tracker.editCell(gridOf(p), 0, 2, { volume: 9 })).toBe(false);                 // nothing changed
    expect(tracker.editCell(gridOf(p), 0, 2, { note: null, sample: null, volume: null })).toBe(true);
    expect(p.channels['1A'][2]).toBe(null);                                          // never {}
    expect(tracker.editCell(gridOf(p), 0, 3, { note: null })).toBe(false);
    expect(validateSong(song, { firstNotes: false }).ok).toBe(true);
  });

  it('every note key gives a song the song model accepts', () => {
    const song = createSong({ rows: 32 });
    let row = 0;
    for (const octave of [1, 4, 7]) {
      for (const k of 'zsxq2u') {
        const patch = tracker.keyToPatch('note', k, { octave, cell: null, samples: 1 });
        if (patch) tracker.editCell(gridOf(song.patterns[0]), 1, row++, patch);
      }
    }
    expect(row).toBeGreaterThan(15);
    expect(validateSong(song, { firstNotes: false }).errors).toEqual([]);
  });
});

describe('what the lists show', () => {
  const f = (tone, noise, env) => ({ tone, noise, env, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 });

  it('an instrument is named for what it is built from', () => {
    expect(tracker.instrumentType({ frames: [f(true, false, false)] })).toBe('tone');
    expect(tracker.instrumentType({ frames: [f(true, false, true)] })).toBe('buzz');
    expect(tracker.instrumentType({ frames: [f(false, true, false)] })).toBe('noise');
    // a lane sound is read from its Switches lane
    expect(tracker.instrumentType({ lanes: {} })).toBe('tone');
    expect(tracker.instrumentType({ lanes: { switches: { steps: [{ tone: true }, { tone: true, buzz: true }], hold: true } } })).toBe('buzz');
    expect(tracker.instrumentType({ lanes: { switches: { steps: [{ tone: true, noise: true }], hold: true } } })).toBe('drum');
    expect(tracker.instrumentType({ lanes: { switches: { steps: [{ noise: true }], hold: true } } })).toBe('noise');
    expect(tracker.instrumentType({ frames: [f(true, true, false), f(true, false, false)] })).toBe('drum');
  });

  it('the instrument a channel uses most, and the first channel to use each', () => {
    const song = createSong({ rows: 8 });
    song.samples.push({ ...song.samples[0] }, { ...song.samples[0] });
    const p = song.patterns[0];
    p.channels['1A'][0] = { note: 60, sample: 1 };
    p.channels['1A'][1] = { note: 60, sample: 2 };
    p.channels['1A'][2] = { note: 60, sample: 2 };
    p.channels['1C'][0] = { note: 60, sample: 1 };
    expect(tracker.mostUsedSample(gridOf(p), 0)).toBe(2);
    expect(tracker.mostUsedSample(gridOf(p), 1)).toBe(null);
    expect(tracker.sampleChannels(song)).toEqual({ 1: 0, 2: 0 });
  });

  it('tempo: speed 6 at 50 Hz with 4 rows a beat is 125 beats a minute', () => {
    expect(tracker.tempo(createSong())).toBe(125);                    // [C: 50 x 60 / (6 x 4)]
    expect(tracker.tempo(createSong({ speed: 3 }))).toBe(250);
  });
});

describe('the text table (NFR-007)', () => {
  it('fills in values and the product name, which is not in the table itself', () => {
    expect(t('inspector.cell', { row: '0C', ch: 'C' })).toBe('Row 0C · channel C');
    expect(t('write.pattern', { pattern: '07' })).toBe('Pattern 07');
    const table = readFileSync('src/ui/strings-en.js', 'utf8');
    expect(table.includes(App.identity.name)).toBe(false);
  });

  it('a name the table lacks shows as [name], so a gap cannot pass for text', () => {
    expect(t('no.such.text')).toBe('[no.such.text]');
    expect(hasString('no.such.text')).toBe(false);
    expect(hasString('menu.file')).toBe(true);
  });

  it('every text the screen files ask for is in the table', () => {
    // The table comes in parts: the start-up one, the Export dialog's,
    // which loads with it (import-export.md 8), the Share stage's, the
    // Sounds stage's, the Song stage's, Settings', MIDI import's and the Pro Sound and Chords stages'.
    load('src/ui/strings-settings-en.js');
    load('src/ui/strings-keys-settings-en.js');
    load('src/ui/strings-midi-en.js');
    load('src/ui/strings-mod-en.js');
    load('src/ui/strings-export-en.js');
    load('src/ui/strings-share-en.js');
    load('src/ui/strings-phone-en.js');
    load('src/ui/strings-phone-menu-en.js');
    load('src/ui/strings-sounds-en.js');
    load('src/ui/strings-draw-en.js');
    load('src/ui/strings-mysounds-en.js');
    load('src/ui/strings-song-en.js');
    load('src/ui/strings-songs-en.js');
    load('src/ui/strings-sfx-en.js');
    load('src/ui/strings-lanes-en.js');
    load('src/ui/strings-start-en.js');
    load('src/ui/strings-margin-en.js');
    load('src/ui/strings-palette-en.js');
    load('src/ui/strings-notation-en.js');
    load('src/ui/strings-menus-en.js');
    load('src/ui/strings-keys-en.js');
    load('src/ui/strings-instrument-en.js');
    load('src/ui/strings-sound-lanes-en.js');
    load('src/ui/strings-arp-en.js');
    load('src/ui/strings-polish-en.js');
    load('src/ui/strings-about-en.js');
    load('src/ui/strings-musicxml-en.js');
    load('src/ui/strings-copysong-en.js');
    load('src/ui/strings-convert-en.js');
    load('src/ui/strings-lessons-en.js');
    load('src/ui/strings-sound-tools-en.js');
    load('src/ui/strings-backing-en.js');
    const missing = [];
    for (const file of readdirSync('src/ui').filter((n) => n.endsWith('.js'))) {
      const source = readFileSync('src/ui/' + file, 'utf8');
      for (const m of source.matchAll(/\bt\('([a-zA-Z0-9.-]+)'[,)]/g)) if (!hasString(m[1])) missing.push(file + ': ' + m[1]);
    }
    expect(missing).toEqual([]);
    // Names put together in the code.
    const built = ['menu.file', 'menu.help', 'stage.write', 'stage.export', 'write.mode.roll', 'write.cols.effects', 'fx.B',
      'chip.AY', 'chip.YM', 'machine.ZX128', 'machine.PENTAGON', 'machine.NEXT', 'instrument.type.tone', 'instrument.type.buzz',
      'instrument.type.noise', 'instrument.type.drum', 'inspector.note', 'inspector.effect', 'inspector.envelope', 'inspector.ornament',
      ...THEMES.map((n) => 'theme.' + n)];
    expect(built.filter((k) => !hasString(k))).toEqual([]);
  });
});

describe('the effects in the inspector (help text C.7, pro-grid.md section 2)', () => {
  it('the thirteen effects, by the help text and pro-grid.md section 6: the code and the name, and the old MOD-style names are gone', () => {
    expect(tracker.EFFECT_HELP).toEqual([
      { id: 'fx.1', code: '1xyz' }, { id: 'fx.2', code: '2xyz' }, { id: 'fx.3', code: '3xyz' },
      { id: 'fx.4', code: '4.yz' }, { id: 'fx.5', code: '5.yz' }, { id: 'fx.6', code: '6.yz' },
      { id: 'fx.7', code: '7xyz' }, { id: 'fx.8', code: '8xyz' },
      { id: 'fx.9', code: '9xyz' }, { id: 'fx.A', code: 'Axyz' }, { id: 'fx.B', code: 'B.yz' },
      { id: 'fx.C', code: 'Cxyz' }, { id: 'fx.D', code: 'Dxyz' }
    ]);
    expect(tracker.EFFECT_HELP.map((e) => t(e.id))).toEqual(['Slide up', 'Slide down', 'Glide to note', 'Sample position',
      'Ornament position', 'On/off', 'Vibrato', 'Buzz vibrato', 'Envelope slide up', 'Envelope slide down', 'Speed', 'Note move', 'Buzz move']);
    for (const old of ['fx.1xx', 'fx.2xx', 'fx.3xx', 'fx.4xy', 'fx.Axy', 'fx.Dxx', 'fx.Exy', 'placeholder.fx.slide-up',
      'placeholder.fx.slide-down', 'placeholder.fx.glide', 'placeholder.fx.envelope', 'placeholder.fx.envelope-off',
      'placeholder.fx.other', 'placeholder.fx.several']) expect(hasString(old), old).toBe(false);
  });

  it('the places of an effect with their full values: x is frames, yz a size of up to four digits, y and z apart for on/off', () => {
    expect(tracker.effectParts({ type: 'slide', delay: 20, step: -300 })).toEqual({ id: 'fx.1', code: '1+++', places: [
      { place: 'x', label: 'fx.place.x', value: 20, min: 0, max: 255, digits: 2 },
      { place: 'yz', label: 'fx.place.yz-step', value: 300, min: 0, max: 32768, digits: 4 }] });
    expect(tracker.effectParts({ type: 'slide', delay: 1, step: 2 }).places[1].max).toBe(32767);
    expect(tracker.effectParts({ type: 'portamento', delay: 1, step: 4 }).places[1]).toEqual({ place: 'yz', label: 'fx.place.yz-step', value: 4, min: 0, max: 32768, digits: 4 });
    expect(tracker.effectParts({ type: 'samplePosition', line: 6 })).toEqual({ id: 'fx.4', code: '4.06', places: [{ place: 'yz', label: 'fx.place.yz-line', value: 6, min: 0, max: 255, digits: 2 }] });
    expect(tracker.effectParts({ type: 'ornamentPosition', step: 26 }).id).toBe('fx.5');
    expect(tracker.effectParts({ type: 'onOff', on: 3, off: 20 })).toEqual({ id: 'fx.6', code: '6.3+', places: [
      { place: 'y', label: 'fx.place.y-on', value: 3, min: 0, max: 255, digits: 2 },
      { place: 'z', label: 'fx.place.z-off', value: 20, min: 0, max: 255, digits: 2 }] });
    expect(tracker.effectParts({ type: 'envelopeSlide', delay: 1, step: -16 }).id).toBe('fx.A');
    expect(tracker.effectParts({ type: 'envelopeSlide', delay: 1, step: 16 }).places[1].max).toBe(32767);
    expect(tracker.effectParts({ type: 'speed', frames: 6 })).toEqual({ id: 'fx.B', code: 'B.06', places: [{ place: 'yz', label: 'fx.place.yz-speed', value: 6, min: 1, max: 255, digits: 2 }] });
  });

  it('each place is named by help text C.7 (fx.place.*), and the stand-in is gone', () => {
    const labels = (e) => tracker.effectParts(e).places.map((p) => p.label);
    expect(labels({ type: 'slide', delay: 1, step: -2 })).toEqual(['fx.place.x', 'fx.place.yz-step']);
    expect(labels({ type: 'portamento', delay: 1, step: 2 })).toEqual(['fx.place.x', 'fx.place.yz-step']);
    expect(labels({ type: 'envelopeSlide', delay: 1, step: 2 })).toEqual(['fx.place.x', 'fx.place.yz-step']);
    expect(labels({ type: 'samplePosition', line: 1 })).toEqual(['fx.place.yz-line']);
    expect(labels({ type: 'ornamentPosition', step: 1 })).toEqual(['fx.place.yz-orn']);
    expect(labels({ type: 'onOff', on: 1, off: 1 })).toEqual(['fx.place.y-on', 'fx.place.z-off']);
    expect(labels({ type: 'speed', frames: 1 })).toEqual(['fx.place.yz-speed']);
    expect(t('fx.place.x', { effect: 'Slide up' })).toBe('Slide up: frames between steps');
    expect(t('fx.place.yz-step', { effect: 'Slide up' })).toBe('Slide up: size of each step');
    expect(t('fx.place.yz-line', { effect: 'Sample position' })).toBe('Sample position: line of the instrument to start from');
    expect(t('fx.place.yz-orn', { effect: 'Ornament position' })).toBe('Ornament position: step of the ornament to start from');
    expect(t('fx.place.y-on', { effect: 'On/off' })).toBe('On/off: frames on');
    expect(t('fx.place.z-off', { effect: 'On/off' })).toBe('On/off: frames off');
    expect(t('fx.place.yz-speed', { effect: 'Speed' })).toBe('Speed: frames for each row');
    expect(hasString('placeholder.fx.place-label')).toBe(false);
    // The inspector's envelope and ornament rows have their own hover help ids.
    const frame = readFileSync('src/ui/frame.js', 'utf8');
    expect(frame).not.toContain("'tracker.cell.envelope'");
    expect(frame).not.toContain("'tracker.cell.ornament'");
  });

  it('the places of a move: x frames per step 1 to 16, yz the depth or the move, a byte; the move named (pro-grid.md section 6)', () => {
    expect(tracker.effectParts({ type: 'vibrato', frames: 2, depth: 40 })).toEqual({ id: 'fx.7', code: '7228', places: [
      { place: 'x', label: 'fx.place.x-frames', value: 2, min: 1, max: 16, digits: 2 },
      { place: 'yz', label: 'fx.place.yz-depth', value: 40, min: 0, max: 255, digits: 2 }] });
    expect(tracker.effectParts({ type: 'buzzVibrato', frames: 16, depth: 1 }).code).toBe('8+01');
    expect(tracker.effectParts({ type: 'move', frames: 3, move: 2 })).toEqual({ id: 'fx.C', code: 'C302', places: [
      { place: 'x', label: 'fx.place.x-frames', value: 3, min: 1, max: 16, digits: 2 },
      { place: 'yz', label: 'fx.place.yz-move', value: 2, min: 0, max: 255, digits: 2 }] });
    expect(tracker.effectParts({ type: 'buzzMove', frames: 1, move: 0 }).id).toBe('fx.D');
    for (const id of ['fx.place.x-frames', 'fx.place.yz-depth', 'fx.place.yz-move', 'fx.move-name']) expect(hasString(id), id).toBe(true);
    expect(tracker.effectWith({ type: 'vibrato', frames: 2, depth: 40 }, 'x', 0)).toBe(null);
    expect(tracker.effectWith({ type: 'vibrato', frames: 2, depth: 40 }, 'x', 16)).toEqual({ type: 'vibrato', frames: 16, depth: 40 });
    expect(tracker.effectWith({ type: 'move', frames: 2, move: 4 }, 'yz', 256)).toBe(null);
    expect(tracker.effectWith({ type: 'buzzMove', frames: 2, move: 4 }, 'yz', 0)).toEqual({ type: 'buzzMove', frames: 2, move: 0 });
    expect(tracker.effectWith({ type: 'move', frames: 2, move: 1 }, 'yz', 3, { moves: 2 })).toBe(null);
    expect(tracker.effectWith({ type: 'move', frames: 2, move: 1 }, 'yz', 2, { moves: 2 })).toEqual({ type: 'move', frames: 2, move: 2 });
    // The move a C or D effect plays, by its number in the Moves list.
    const song = { moves: [{ name: 'Bend', steps: [1], loop: 0 }, { name: 'Wobble', steps: [2, -2], loop: 0 }] };
    expect(tracker.moveOf(song, { type: 'move', frames: 1, move: 2 })).toBe(song.moves[1]);
    expect(tracker.moveOf(song, { type: 'buzzMove', frames: 1, move: 1 })).toBe(song.moves[0]);
    expect(tracker.moveOf(song, { type: 'move', frames: 1, move: 0 })).toBe(null);
    expect(tracker.moveOf(song, { type: 'move', frames: 1, move: 3 })).toBe(null);
    expect(tracker.moveOf({}, { type: 'vibrato', frames: 1, depth: 3 })).toBe(null);
  });

  it('a place set to a new value gives the effect with it, or null outside its range', () => {
    expect(tracker.effectWith({ type: 'slide', delay: 20, step: -300 }, 'x', 3)).toEqual({ type: 'slide', delay: 3, step: -300 });
    expect(tracker.effectWith({ type: 'slide', delay: 1, step: -300 }, 'yz', 0x123)).toEqual({ type: 'slide', delay: 1, step: -0x123 });
    expect(tracker.effectWith({ type: 'slide', delay: 1, step: 2 }, 'yz', 0x8000)).toBe(null);
    expect(tracker.effectWith({ type: 'slide', delay: 1, step: -2 }, 'yz', 0x8000)).toEqual({ type: 'slide', delay: 1, step: -0x8000 });
    expect(tracker.effectWith({ type: 'portamento', delay: 1, step: 2 }, 'yz', 0x8000)).toEqual({ type: 'portamento', delay: 1, step: 0x8000 });
    expect(tracker.effectWith({ type: 'onOff', on: 3, off: 20 }, 'z', 2)).toEqual({ type: 'onOff', on: 3, off: 2 });
    expect(tracker.effectWith({ type: 'speed', frames: 6 }, 'yz', 0)).toBe(null);
    expect(tracker.effectWith({ type: 'speed', frames: 6 }, 'yz', 256)).toBe(null);
    expect(tracker.effectWith({ type: 'samplePosition', line: 6 }, 'x', 1)).toBe(null);           // not one of its places
    expect(tracker.effectWith({ type: 'envelopeSlide', delay: 1, step: -16 }, 'yz', 5)).toEqual({ type: 'envelopeSlide', delay: 1, step: -5 });
    expect(tracker.effectWith({ type: 'samplePosition', line: 6 }, 'yz', 1.5)).toBe(null);
  });
});

describe('the screen files', () => {
  it('every icon asked for exists', () => {
    const missing = [];
    for (const file of ['frame.js', 'tracker.js']) {
      const source = readFileSync('src/ui/' + file, 'utf8');
      for (const m of source.matchAll(/(?:ui\.icon\(doc, |iconButton\()'([a-z]+)'/g)) if (!ICON_NAMES.includes(m[1])) missing.push(m[1]);
    }
    expect(missing).toEqual([]);
    for (const stage of ['write', 'sound', 'chords', 'arrange', 'convert', 'polish', 'export']) expect(ICON_NAMES).toContain(stage);
  });

  it('colours live only in the tokens file: no other style sheet names one', () => {
    const found = [];
    for (const file of readdirSync('src/ui').filter((n) => n.endsWith('.css') && n !== 'tokens.css')) {
      readFileSync('src/ui/' + file, 'utf8').split('\n').forEach((line, i) => {
        if (/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(line.replace(/#app\b/g, ''))) found.push(file + ':' + (i + 1));
      });
    }
    expect(found).toEqual([]);
  });

  it('every theme sets every colour the dark theme sets', () => {
    const css = readFileSync('src/ui/tokens.css', 'utf8');
    const block = (selector) => css.slice(css.indexOf(selector + ' {')).split('}')[0];
    const names = (text) => Array.from(text.matchAll(/(--(?:bg|line|grid|text|accent|playing|warn|danger|idea|focus|part|scrim)[a-z0-9-]*):/g), (m) => m[1]);
    const dark = names(block('#app'));
    expect(dark.length).toBeGreaterThan(35);
    for (const theme of ['light', 'contrast', 'retro']) {
      const own = names(block('#app[data-theme="' + theme + '"]'));
      expect(dark.filter((n) => !own.includes(n)), theme).toEqual([]);
    }
  });

  it('the noise generator has its own colour, --noise, with the four values in the tokens document', () => {
    const css = readFileSync('src/ui/tokens.css', 'utf8');
    const block = (selector) => css.slice(css.indexOf(selector + ' {')).split('}')[0];
    const row = readFileSync('docs/design/tokens.md', 'utf8').split('\n').find((l) => l.startsWith('| `--noise` |'));
    const [dark, light, contrast, retro] = row.split('|').map((c) => c.trim()).filter((c) => /^#[0-9A-Fa-f]{6}$/.test(c));
    const value = (selector) => (block(selector).match(/--noise:\s*(#[0-9A-Fa-f]{6})/) || [])[1];
    expect(value('#app')).toBe(dark);
    expect(value('#app[data-theme="light"]')).toBe(light);
    expect(value('#app[data-theme="contrast"]')).toBe(contrast);
    expect(value('#app[data-theme="retro"]')).toBe(retro);
    // The Pro grid's noise column and the mixer's Noise strip use it, not
    // --part-5, which is kept for a later extra part.
    expect(readFileSync('src/ui/frame.css', 'utf8')).toMatch(/\.w-noise \{ color: var\(--noise\); \}/);
    for (const file of ['frame.css', 'frame.js', 'tracker.js']) {
      expect(readFileSync('src/ui/' + file, 'utf8').includes('--part-5'), file).toBe(false);
    }
    expect(readFileSync('src/ui/frame.js', 'utf8')).toContain("strip('noise', null, 'var(--noise)')");
  });
});

describe('the store', () => {
  const store = () => createStore({ song: createSong({ rows: 16 }), layout: layoutFor({ width: 1440, height: 900 }) });

  it('starts at the top of the first pattern, with the keys on Try out (UIX-042), with the first instrument', () => {
    const s = store().state;
    expect(s).toMatchObject({ position: 0, row: 0, channel: 0, field: 'note', octave: 4, step: 1, keys: 'try', editMode: false, instrument: 0, theme: 'dark' });
    expect(s.panels).toEqual({ left: 'docked', right: 'docked', bottom: 'dock' });
  });

  it('tells listeners which settings changed, and nothing when none did', () => {
    const s = store();
    const heard = [];
    s.subscribe((state, changed) => heard.push(changed));
    s.set({ row: 3, channel: 0 });
    s.set({ row: 3 });
    s.set({ panels: { left: 'rail' } });
    expect(heard).toEqual([['row'], ['panels']]);
    expect(s.state.panels).toEqual({ left: 'rail', right: 'docked', bottom: 'dock' });
  });

  it('keeps the cursor inside the pattern', () => {
    const s = store();
    s.set({ row: 99, channel: 7 });
    expect(s.state.row).toBe(15);
    expect(s.state.channel).toBe(2);
    s.set({ position: 5 });
    expect(s.state.position).toBe(0);
  });

  it('refuses a setting or a theme it does not have', () => {
    expect(() => store().set({ colour: 'red' })).toThrow(RangeError);
    expect(() => store().set({ theme: 'neon' })).toThrow(RangeError);
  });

  it('a change to the song is heard as "song", with where it was', () => {
    const s = store();
    const heard = [];
    s.subscribe((state, changed, what) => heard.push([changed, what]));
    const where = { pattern: 0, channel: 1, row: 2 };
    expect(s.edit((song) => tracker.editCell(gridOf(song.patterns[0]), 1, 2, { note: 60 }), where)).toBe(true);
    expect(s.edit(() => false, where)).toBe(false);
    expect(heard).toEqual([[['song'], where]]);
  });

  it('a new song puts the cursor back at the start', () => {
    const s = store();
    s.set({ row: 9, channel: 2, field: 'volume' });
    s.setSong(createSong({ rows: 4 }));
    expect(s.state).toMatchObject({ position: 0, row: 0, channel: 0, field: 'note' });
    expect(s.pattern().rows).toBe(4);
  });
});

describe('the buzz period as a note, and "follow the note" (Pro grid, envelope period column)', () => {
  const song = () => createSong({ rows: 8 });
  const lookup = (s) => App.core.songPeriodLookup(s);
  const saw = (s, n, ratio) => App.core.buzzPeriodForNote(lookup(s)(n), 8, ratio);

  it('a period that is a note\'s buzz period for the song\'s tuning is found as that note', () => {
    const s = song();
    const found = tracker.envNoteOf(s, 8, saw(s, 48, 1));
    expect(found.note).toBe(48);
    expect(Math.abs(found.cents)).toBeLessThan(30);
    expect(tracker.envNoteOf(s, 8, 0x1234)).toBe(null);
  });

  it('a triangle shape is half a saw\'s period for the same note', () => {
    const s = song();
    const p = App.core.buzzPeriodForNote(lookup(s)(48), 10);
    expect(tracker.envNoteOf(s, 10, p).note).toBe(48);
    expect(tracker.envPeriodFor(s, 10, 48, 0)).toBe(p);
    expect(tracker.envPeriodFor(s, 8, 48, 0)).toBe(saw(s, 48, 1));
  });

  it('an octave offset halves the period for each octave up', () => {
    const s = song();
    expect(tracker.envPeriodFor(s, 8, 48, 1)).toBe(saw(s, 48, 0.5));
    expect(tracker.envPeriodFor(s, 8, 48, -1)).toBe(saw(s, 48, 2));
  });

  it('the row text shows the note name, with the cents for the hover, only when asked to', () => {
    const s = song();
    const p = createSong({ rows: 4 }).patterns[0];
    p.channels['1A'][0] = { note: 48, envelope: { shape: 8, period: saw(s, 48, 1) } };
    p.channels['1A'][1] = { note: 48, envelope: { shape: 8, period: 0x1234 } };
    expect(tracker.rowText(gridOf(p), 0).period).toBe(tracker.hex(saw(s, 48, 1), 4));
    const shown = tracker.rowText(gridOf(p), 0, { song: s, mode: 'note' });
    expect(shown.period).toBe(tracker.noteName(48));
    expect(shown.cents).toMatch(/^-?\d+$/);
    expect(tracker.rowText(gridOf(p), 1, { song: s, mode: 'note' })).toMatchObject({ period: '1234', cents: '' });
    expect(tracker.rowText(gridOf(p), 0, { song: s, mode: 'hex' }).period).toBe(tracker.hex(saw(s, 48, 1), 4));
  });

  it('a note key typed in the period column sets every shaped cell of the row to that note\'s period', () => {
    const s = song();
    const p = s.patterns[0];
    p.channels['1A'][2] = { note: 40, envelope: { shape: 8, period: 1 } };
    p.channels['1B'][2] = { note: 52, envelope: { shape: 10, period: 1 } };
    const r = tracker.typeRowNote(s, gridOf(p), 2, 'z', 4);
    expect(r).toEqual({ changed: true });
    expect(p.channels['1A'][2].envelope.period).toBe(tracker.envPeriodFor(s, 8, 60, 0));
    expect(p.channels['1B'][2].envelope.period).toBe(tracker.envPeriodFor(s, 10, 60, 0));
    expect(tracker.typeRowNote(s, gridOf(p), 2, 'k', 4)).toBe(null);
    expect(tracker.typeRowNote(s, gridOf(p), 5, 'z', 4)).toEqual({ changed: false, noShape: true });
  });

  it('the follow switch is per row: on, each shaped note remembers its octave offset; off, it is gone', () => {
    const s = song();
    const p = s.patterns[0];
    p.channels['1A'][3] = { note: 48, envelope: { shape: 8, period: saw(s, 48, 0.5) } };
    p.channels['1B'][3] = { envelope: { shape: 8, period: 10 } };
    expect(tracker.toggleFollow(s, gridOf(p), 3)).toEqual({ changed: true, on: true });
    expect(p.channels['1A'][3].envelope).toEqual({ shape: 8, period: saw(s, 48, 0.5), follow: 1 });
    expect(p.channels['1B'][3].envelope).toEqual({ shape: 8, period: 10 });
    expect(tracker.rowText(gridOf(p), 3, { song: s, mode: 'note' }).follow).toBe(true);
    expect(tracker.toggleFollow(s, gridOf(p), 3)).toEqual({ changed: true, on: false });
    expect(p.channels['1A'][3].envelope).toEqual({ shape: 8, period: saw(s, 48, 0.5) });
    expect(tracker.toggleFollow(s, gridOf(p), 6)).toEqual({ changed: false, on: false });
  });

  it('a note changed on a following cell moves its period with it', () => {
    const s = song();
    const p = s.patterns[0];
    p.channels['1A'][4] = { note: 48, envelope: { shape: 8, period: saw(s, 48, 2), follow: -1 } };
    const patch = tracker.followPatch(s, p.channels['1A'][4], 55);
    expect(patch.envelope).toEqual({ shape: 8, period: saw(s, 55, 2), follow: -1 });
    expect(tracker.followPatch(s, { note: 48, envelope: { shape: 8, period: 9 } }, 55)).toBe(null);
    expect(tracker.followPatch(s, p.channels['1A'][4], 'off')).toBe(null);
  });

  it('a followed cell is still a valid song cell, and a bad offset is not', () => {
    const s = song();
    s.patterns[0].channels['1A'][0] = { note: 48, envelope: { shape: 8, period: 100, follow: 0 } };
    expect(validateSong(s, { firstNotes: false }).errors).toEqual([]);
    s.patterns[0].channels['1A'][0] = { note: 48, envelope: { shape: 8, period: 100, follow: 9 } };
    expect(JSON.stringify(validateSong(s))).toMatch(/follow/);
  });

  it('the buzz and settings words have their final ids', () => {
    expect(hasString('grid.env-note')).toBe(true);
    expect(hasString('grid.follow')).toBe(true);
    expect(hasString('settings.env-period')).toBe(true);
    expect(hasString('settings.env-period.help')).toBe(true);
    expect(hasString('madefor.retune')).toBe(true);
    expect(hasString('madefor.report')).toBe(true);
  });
});

describe('transposing moves a following buzz period with its note', () => {
  it('a followed cell is retuned, a plain one keeps its period', () => {
    const s = createSong({ rows: 4 });
    const p = s.patterns[0];
    const look = App.core.songPeriodLookup(s);
    p.channels['1A'][0] = { note: 48, envelope: { shape: 8, period: App.core.buzzPeriodForNote(look(48), 8), follow: 0 } };
    p.channels['1B'][0] = { note: 48, envelope: { shape: 8, period: 99 } };
    App.core.transpose(s, {}, { by: 12, unit: 'note' });
    expect(p.channels['1A'][0].note).toBe(60);
    expect(p.channels['1A'][0].envelope).toEqual({ shape: 8, period: App.core.buzzPeriodForNote(look(60), 8), follow: 0 });
    expect(p.channels['1B'][0].envelope).toEqual({ shape: 8, period: 99 });
  });
});
