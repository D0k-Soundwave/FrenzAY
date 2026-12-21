// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-029, FMT-030, ENG-016. The block fixture (read the header of
// tests/helpers/block-fixture.js): for every block of parts of every song the
// foundation guard holds, at every order position it plays, on the 128K and
// the Pentagon, the input the planner is handed and the register frames of the
// position must be what tests/golden/block-fixture/blocks.json.gz recorded
// from the code before blocks were written as cells. A later part that writes
// a block as cells checks against the same file. A deliberate change
// re-records it in a commit of its own, with the reason in its message:
//
//   node tests/helpers/block-fixture.js record
'use strict';
const fs = require('node:fs');
const { describe, it, expect } = require('../helpers/harness.js');
const B = require('../helpers/block-fixture.js');

const fixture = B.read();
if (!fixture) throw new Error('no fixture: run node tests/helpers/block-fixture.js record');
const tables = { inputs: {}, frames: {} };
const now = {};
B.songs().forEach(([id, song]) => {
  const per = {};
  let any = false;
  B.MACHINES.forEach((m) => { per[m] = B.measure(song, m, tables); any = any || per[m].length > 0; });
  if (any) now[id] = per;
});

describe('the block fixture: every block of parts at every position plays and is planned as recorded', () => {
  it('the file is under GitHub\'s 100 MiB limit and its machines are the two', () => {
    expect(fs.statSync(B.FIXTURE).size < B.GITHUB_FILE_LIMIT).toBe(true);
    expect(fixture.machines).toEqual(['ZX128', 'PENTAGON']);
  });
  it('the same songs have a block of parts', () => {
    expect(Object.keys(now)).toEqual(Object.keys(fixture.songs));
  });
  it('every position names a stored input and a stored frame run, and every stored one is used', () => {
    const inputs = new Set();
    const frames = new Set();
    Object.values(fixture.songs).forEach((per) => B.MACHINES.forEach((m) => per[m].forEach((p) => {
      expect(typeof fixture.inputs[p.input]).toBe('string');
      expect(typeof fixture.frames[p.frames]).toBe('string');
      expect(B.unpack(fixture.frames[p.frames]).length).toBe(p.count);
      inputs.add(p.input);
      frames.add(p.frames);
    })));
    expect(inputs.size).toBe(Object.keys(fixture.inputs).length);
    expect(frames.size).toBe(Object.keys(fixture.frames).length);
  });
  it('positions whose frames are equal are stored once', () => {
    expect(new Set(Object.values(fixture.frames)).size).toBe(Object.keys(fixture.frames).length);
    expect(new Set(Object.values(fixture.inputs)).size).toBe(Object.keys(fixture.inputs).length);
  });
});

describe('the block fixture: each song, both machines', () => {
  Object.keys(fixture.songs).forEach((id) => {
    B.MACHINES.forEach((machine) => {
      it(`${id} on ${machine}: the positions, their planner input and their frames are the recorded ones`, () => {
        const was = fixture.songs[id][machine];
        const here = now[id] ? now[id][machine] : [];
        expect(here.map((p) => p.position + '@' + p.pattern + ' ' + p.from + '+' + p.count + ' ' + p.pace + ' ' + p.before))
          .toEqual(was.map((p) => p.position + '@' + p.pattern + ' ' + p.from + '+' + p.count + ' ' + p.pace + ' ' + p.before));
        was.forEach((p, i) => {
          expect(here[i].input, `position ${p.position}: the planner input moved`).toBe(p.input);
          expect(here[i].frames, `position ${p.position}: the frames moved`).toBe(p.frames);
          expect(tables.frames[here[i].frames]).toBe(fixture.frames[p.frames]);
        });
      });
    });
  });
});
