// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-007, SND-010. Copy a sound's words (help text W.2 and W.3, settled
// 29 November 2026): no stand-in id is left for the copy screens, each settled
// id has its wording, the touch wordings of step 1 and the five hover rows
// have their help entries.
'use strict';
const fs = require('fs');
const path = require('path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/strings-sounds-en.js');
const { t } = App.ui;
const ROOT = path.join(__dirname, '..', '..', '..');

describe('help text W.3: the stand-ins are gone', () => {
  it('no placeholder.copy id is in the string table', () => {
    expect(App.ui.stringIds('en').filter((id) => /^placeholder\.copy\./.test(id) && true)).toEqual([]);
  });
  it('no source file asks for one', () => {
    ['src/ui/copy-sound.js', 'src/ui/copy-model.js', 'src/analysis/copy-sound.js'].forEach((f) => {
      expect(/placeholder\.copy\./.test(fs.readFileSync(path.join(ROOT, f), 'utf8'))).toBe(false);
    });
  });
  it('each settled id has its wording', () => {
    const words = {
      'copy.hit': 'hit', 'copy.found': '{file} · {seconds} s · {n} notes and hits found', 'copy.take.everything': 'Everything',
      'copy.trim.start': 'Start of the part to copy', 'copy.stop': 'Stop', 'copy.mic-name': 'Microphone', 'copy.at': 'copied at {note}',
      'copy.kind.tone-hiss': 'Tone with a little hiss', 'copy.kind.buzz-tone': 'Buzz with tone',
      'copy.silent': 'There is no sound in this part of the recording.',
      'copy.mic-refused': 'The browser was not allowed to use the microphone. Allow it in the browser\'s site settings and try again.',
      'copy.mic-none': 'No microphone was found. Plug one in and try again.',
      'copy.mic-error': 'The microphone could not be started. Check it is plugged in and try again.',
      'sounds.copy.step1.touch': 'Tap a note or hit to copy · drag its edges to trim',
      'sounds.copy.step1.phone': 'Tap a note or hit · drag the edges'
    };
    Object.keys(words).forEach((id) => expect(t(id, { file: '{file}', seconds: '{seconds}', n: '{n}', note: '{note}' })).toBe(words[id]));
  });
});

describe('help text W.2: the hover rows', () => {
  it('take, step1 (and its touch forms), step2, recording and ours are in the help data', () => {
    const data = fs.readFileSync(path.join(ROOT, 'src/ui/help/registry-data.js'), 'utf8');
    ['take', 'step1', 'step1.touch', 'step1.phone', 'step2', 'recording', 'ours'].forEach((id) => {
      expect(data.indexOf('"sounds.copy.' + id + '"') !== -1).toBe(true);
    });
  });
});

describe('help text W.3 and W.4: settled ids', () => {
  it('make.for, make.blend.mine, copy.status and the touch form have their wording', () => {
    expect(t('make.for', { part: 'Tune' })).toBe('Sound for: Tune');
    expect(t('make.blend.mine')).toBe('This sound');
    expect(t('copy.status.touch')).toBe('Tap a note in the recording to copy it · Describe it and Shape it change the copy');
  });
  it('no stand-in id is left for make.for, make.blend.mine or the song report', () => {
    require('../../helpers/harness.js').load('src/ui/strings-copysong-en.js');
    require('../../helpers/harness.js').load('src/ui/strings-midi-en.js');
    expect(App.ui.stringIds('en').filter((id) => /^placeholder\.(make\.for|make\.blend\.mine|copysong|midi\.import\.balanced)/.test(id))).toEqual([]);
  });
  it('the report wordings changed by W.4', () => {
    expect(t('copysong.range-down.one', { part: 'Bass' }, 'simple')).toBe('The Bass was too high for the chip and is moved down an octave.');
    expect(t('copysong.range-up.one', { part: 'Bass' }, 'pro')).toBe('The Bass is moved up an octave into the chip\'s good range.');
    // copysong.tempo-nearest retired with true tempo (EDT-020).
    expect(App.ui.hasString('copysong.tempo-nearest')).toBe(false);
    expect(App.ui.hasString('midi.import.tempo-nearest')).toBe(false);
  });

  it('the tempo line in Pro names the speeds in turn, or the one speed (help text AV)', () => {
    expect(App.ui.t('copysong.tempo', { bpm: 120, speeds: '6, 6, 6, 7' }, 'pro')).toBe('Tempo 120 bpm: 6, 6, 6, 7 frames a step, in turn.');
    expect(App.ui.t('copysong.tempo.one-speed', { bpm: 125, speed: 6 }, 'pro')).toBe('Tempo 125 bpm: 6 frames a step.');
  });

  it('the drums sentences are help text W.21 in both views', () => {
    load('src/ui/strings-copysong-en.js');
    ['simple', 'pro'].forEach((v) => {
      expect(t('copysong.drums-pitched', { n: 4 }, v)).toBe('No drums were added: most hits had a clear pitch, so they became notes.');
      expect(t('copysong.drums-pitched.one', {}, v)).toBe('No drums were added: the hit had a clear pitch, so it became a note.');
      expect(t('copysong.drums-notes', { n: 3 }, v)).toBe('3 hits had a clear pitch, so they became notes.');
      expect(t('copysong.drums-notes.one', {}, v)).toBe('1 hit had a clear pitch, so it became a note.');
    });
  });
});
