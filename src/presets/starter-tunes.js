// SPDX-License-Identifier: CC0-1.0
// Starter tunes: a 16-bar tune for a style starter, in the style, with
// sounds chosen for it from the chip library. The first four (list):
// Reggae and ska, Metal, Game loop and the four-chord pop song; the next
// (awaiting), the third batch (awaiting3) and the fourth batch (awaiting4)
// are kept apart, each batch for its own marks. Ten styles stay (D0k, 11
// December 2026): the others are taken out with their tunes. Each is
// written from its style's recipe in the songwriting research (key, tempo,
// chords bar by bar, bass habit, drum pattern, melody shape): an 8-bar A
// and an 8-bar B that answers it, one drum fill. {app}'s own tunes, new and
// quoting no existing tune; CC0 1.0, as they become part of users' songs
// (docs/09-licensing.md). Not loaded by the app yet: the starters take them
// once they are approved.
//
// A tune: { id (the style starter's, or a new one), key, tempo (beats a
// minute: each lands on whole frames a step on the 128K), sounds ({ tune,
// chords, bass }: chip library ids), fill ({ bass, chords }: the Bass line
// and Chord part Fill for me rewrites a bar in when its chord changes, the
// style starter's, presets/chord-sets.js), kit, beats (its own beats, each line
// keyed by a drum id of the kit), planner (optional: the song's own
// planner settings), tone (optional: the parts that play their sound's
// tone version, its Lite, where another part has the buzz), own (optional:
// the tune's own sounds, ui/start-model.js useOwn), marks (optional: { name: note fields }, the scene's features a
// note marked 'E4:2!name' plays, SND-028), every (optional: { part: mark },
// the mark every note of that part takes that has none), order, loop, blocks }. A block: { name,
// beat (a Beats menu id or one of its own), chords (the Chords line of
// every bar that has none), bars }. A bar: 'Chord | tune ; chords=... ;
// bass=... ; drums=beat' (ui/start-model.js, starter tunes): 'E4:2' a note
// for 2 steps, 'E4:2/' one that slides in from below, 'E4:2!drop' one with the mark drop, '-:2' a rest, 'E2+B2:1' notes together, 'c:4' the bar's
// chord, 'X*4' and '(X Y)*4' repeats, '@A.2' bar 2 of block A.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var presets = App.presets = App.presets || {};

  function block(name, more, bars) {
    var b = { name: name, bars: bars };
    Object.keys(more || {}).forEach(function (k) { b[k] = more[k]; });
    return b;
  }
  // A text n times over: a drum line of several bars.
  function rep(text, n) { return new Array(n + 1).join(text); }
  // The genre rewrites (docs/design/presets/genre-rewrites.md). A section's
  // beat over a block of up to 8 bars (or `bars`, a bar of `steps`, 16 if
  // not given): each line one bar, repeated, or a line as long as the whole
  // beat, as it is; and a crash (or the drum `accent`) on the block's first
  // step.
  function sectionBeat(lines, bars, steps, accent) {
    var n = bars || 8, s = steps || 16;
    var b = { bars: n, lines: {} };
    if (steps) b.steps = s;
    Object.keys(lines).forEach(function (d) { b.lines[d] = lines[d].length === n * s ? lines[d] : rep(lines[d], n); });
    b.lines[accent || 'crash'] = 'X' + rep('.', n * s - 1);
    return b;
  }
  // A section's accent heard: a drum part plays one drum at a time, and
  // of two struck on the same step the planner keeps the kick or the snare
  // (a cymbal or a bell is not heard), so every other drum is taken off
  // the block's first `until` steps and the accent rings alone until then.
  function accentAlone(beat, until, accent) {
    Object.keys(beat.lines).forEach(function (d) {
      if (d !== (accent || 'crash')) beat.lines[d] = rep('.', until) + beat.lines[d].slice(until);
    });
    return beat;
  }
  // A bar's Chords line with its first `steps` steps rested, so the section
  // accent rings (a drum is cut to its attack where the Chords hold a note:
  // the crash takes the Chords' channel). A note that runs on past them is
  // struck again where the rest ends.
  function restFirst(bar, steps) {
    return bar.replace(/(; chords=)([^;]*)/, function (m, key, text) {
      var flat = text.trim(), was = '';
      // Repeats, the innermost first: '(a (b c)*2)*2' and 'x*3'.
      while (was !== flat) {
        was = flat;
        flat = flat.replace(/\(([^()]*)\)\*(\d+)/, function (all, g, n) { return new Array(Number(n) + 1).join(' ' + g.trim()).trim(); })
          .replace(/([^\s()]+)\*(\d+)/, function (all, t, n) { return new Array(Number(n) + 1).join(' ' + t).trim(); });
      }
      flat = flat.split(/\s+/);
      var left = steps, out = ['-:' + steps];
      flat.forEach(function (tok) {
        var at = tok.lastIndexOf(':'), len = Number(tok.slice(at + 1));
        if (left >= len) { left -= len; return; }
        out.push(left > 0 ? tok.slice(0, at) + ':' + (len - left) : tok);
        left = 0;
      });
      return key + out.join(' ') + ' ';
    });
  }
  // Metal's riff bar, the first of its intro, verse and end riff, written
  // whole where a bar copies it.
  var MT_RIFF = 'Em | E2:2 -:1 G2:1 -:2 F2:1 -:3 Bb2:1 A2:1 -:2 G2:1 F2:1 ; chords=E2+B2:2 -:1 G2+D3:1 -:2 F2+C3:1 -:3 Bb2+F3:1 A2+E3:1 -:2 G2+D3:1 F2+C3:1 ; bass=E1:1*3 G1:1 E1:1*2 F1:1 E1:1*3 Bb1:1 A1:1 E1:1*2 G1:1 F1:1';
  // A drum as the kits write one (presets/part-sounds.js): its levels in
  // hex, its pitch and its noise at each frame (null: none).
  function framed(id, name, role, levels, hz, noise) {
    return { id: id, name: name, role: role, frames: levels.split('').map(function (c, age) { return { level: parseInt(c, 16), hz: hz[age] === undefined ? null : hz[age], noise: noise[age] === undefined ? null : noise[age] }; }) };
  }
  function tune(id, head, blocks) {
    var t = { id: id, time: '4/4', blocks: blocks };
    Object.keys(head).forEach(function (k) { t[k] = head[k]; });
    return t;
  }

  presets.starterTunes = {
    list: [
      // Reggae: one drop at 83.4 (9 frames a step); offbeat chords, a bass
      // that leaves gaps, a short phrase after the first beat. B is the ska
      // answer at twice the feel: chords on every other step, a walking
      // bass a note every two steps, the ska beat at double time.
      tune('reggaeSka', {
        key: 'G', tempo: 83.4, kit: 'rockKit',
        fill: { bass: 'rootFifth', chords: 'stabs' },
        sounds: { tune: 'leadArp4', chords: 'padPlain1', bass: 'bassBuzz4' },
        beats: {
          'reggae-one-drop': { lines: { kick: '........X.......', rim: '........X.......', hat: '..x...x...x...x.' } },
          'ska-double': { lines: { kick: 'X...X...X...X...', snare: '..X...X...X...X.', hat: '.x.x.x.x.x.x.x.x' } }
        },
        order: ['A', 'B'], loop: 'A'
      }, [
        block('A', { beat: 'reggae-one-drop', chords: '(-:2 c:1 -:1)*4' }, [
          'G | -:2 B4:2 D5:2 B4:1 A4:1 G4:2 -:6 ; bass=G1:3 -:3 G1:2 D2:4 -:4',
          'C | -:2 C5:2 E5:2 C5:1 B4:1 G4:2 -:6 ; bass=C2:3 -:3 C2:2 G1:4 -:4',
          'D | -:2 D5:2 F#5:2 D5:1 C5:1 A4:2 -:6 ; bass=D2:3 -:3 D2:2 A1:4 -:4',
          'C | -:2 E5:2 G5:2 E5:1 D5:1 C5:4 -:4 ; bass=C2:3 -:3 C2:2 G1:4 -:2 A1:2',
          '@A.1', '@A.2', '@A.3',
          'C | -:2 E5:2 G5:2 E5:1 D5:1 E5:8 ; bass=C2:3 -:3 C2:2 G1:4 -:2 A1:2'
        ]),
        block('B', { beat: 'ska-double', chords: '(-:1 c:1)*8' }, [
          'G | G5:2 F#5:1 G5:1 D5:2 B4:2 G4:2 B4:2 D5:4 ; bass=G1:2 A1:2 B1:2 C2:2 D2:2 E2:2 D2:2 B1:2',
          'C | E5:2 D5:1 E5:1 C5:2 G4:2 E4:2 G4:2 C5:4 ; bass=C2:2 D2:2 E2:2 C2:2 G1:2 A1:2 G1:2 F#1:2',
          'G | D5:2 C5:1 D5:1 B4:2 G4:2 B4:2 D5:2 G5:4 ; bass=G1:2 B1:2 D2:2 B1:2 G1:2 A1:2 B1:2 C2:2',
          'D | F#5:2 E5:1 F#5:1 A5:4 -:4 F#5:2 E5:2 ; bass=D2:2 E2:2 F#2:2 A2:2 D2:2 C2:2 A1:2 F#1:2',
          '@B.1',
          '@B.2 ; bass=C2:2 D2:2 E2:2 G2:2 E2:2 D2:2 C2:2 E2:2',
          'D | A5:2 G5:1 F#5:1 D5:2 C5:2 A4:2 C5:2 F#5:4 ; bass=D2:2 E2:2 F#2:2 A2:2 D2:2 C2:2 A1:2 F#1:2',
          'G | G5:6 D5:2 B4:2 G4:2 -:4 ; bass=G1:4 D2:2 B1:2 G1:4 -:4 ; drums=snare-roll'
        ])
      ]),

      // Metal (genre-rewrites.md, 9 December 2026): E minor at 160 bpm (the
      // true-tempo run of 5 and 4 frames a step), with the Phrygian F (the
      // flat second) and the tritone Bb; 52 bars: Intro riff 4, Verse 8 (the
      // chug), Chorus 8 (open), Break 4 at half time, Solo 8, Verse 8,
      // Chorus 8, End riff 4, repeating from the Verse (the verse again
      // before the second chorus, so the song has 48 bars or more before
      // the loop; the end riff 4 bars, not 2: a 2-bar block cannot hold 160
      // bpm within 0.25% on the Pentagon, 32 steps of 4.5625 or 4.59375
      // frames against 4.578). The riff is the Bass: palm-muted sixteenths on low E with
      // the riff's notes as accents; the Power chord's tone version stabs on
      // the same accents and holds in the chorus. The lead is the Overdriven
      // guitar, which has the song's one buzz (D0k, 10 December 2026: low,
      // two octaves under the Lead guitar it replaced; the Bass plays its
      // tone version). In the intro and the verse it doubles the riff's
      // accents an octave up (the riff is the tune; the Tune plays in every
      // block); it sings long notes over the open chorus and has the solo:
      // fast runs and a high held note. Double kick in
      // sixteenths under the verse and chorus, the ride in the chorus, snare
      // on 2 and 4 (on 3 in the half-time break), a crash on each section
      // start and a fill into each new section.
      tune('metal', {
        key: 'Em', tempo: 160, kit: 'rockKit',
        fill: { bass: 'eighths', chords: 'stabs' },
        sounds: { tune: 'overdrivenGuitar', chords: 'powerChord', bass: 'palmChug' },
        tone: ['chords', 'bass'],
        // The Overdriven guitar as the audition page played it: its tone
        // version, which most notes this low take, two level steps up.
        own: { sounds: { tune: { name: 'Overdriven guitar', sound: { volume: 'F', buzz: { shape: 8, tone: true, detune: 1 },
          vibrato: { cents: 15, hz: 5.5, from: 15 }, lite: { volume: 'FFFFFF|F', vibrato: { cents: 15, hz: 5.5, from: 15 }, fade: 1 },
          ranges: [{ from: 41, sound: { volume: 'FFFFFF|F', vibrato: { cents: 15, hz: 5.5, from: 15 }, fade: 1 } }] } } } },
        beats: {
          'mt-intro': accentAlone(sectionBeat({ kick: 'X...X...X...X...', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }), 4),
          'mt-verse': accentAlone(sectionBeat({ kick: 'xxxxxxxxxxxxxxxx', snare: '....X.......X...' }), 4),
          'mt-chorus': accentAlone(sectionBeat({ kick: 'xxxxxxxxxxxxxxxx', snare: '....X.......X...', ride: 'x.x.x.x.x.x.x.x.' }), 4),
          'mt-break': accentAlone(sectionBeat({ kick: 'X.....x.........', snare: '........X.......', hat: 'x...x...x...x...' }), 4),
          'mt-solo': accentAlone(sectionBeat({ kick: 'X.x.X.x.X.x.X.x.', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }), 4)
        },
        order: ['Intro', 'Verse', 'Chorus', 'Break', 'Solo', 'Verse', 'Chorus', 'End'], loop: 'Verse'
      }, [
        block('Intro', { beat: 'mt-intro' }, [
          restFirst(MT_RIFF, 4),
          MT_RIFF, MT_RIFF,
          'Em | E2:2 -:1 G2:1 -:2 F2:1 -:1 Bb2:2 A2:2 G2:2 F2:2 ; chords=E2+B2:2 -:1 G2+D3:1 -:2 F2+C3:1 -:1 Bb2+F3:2 A2+E3:2 G2+D3:2 F2+C3:2 ; bass=E1:1*3 G1:1 E1:1*2 F1:1 E1:1 Bb1:2 A1:2 G1:2 F1:2 ; drums=snare-roll'
        ]),
        block('Verse', { beat: 'mt-verse' }, [restFirst(MT_RIFF, 4), MT_RIFF, MT_RIFF, '@Intro.4 ; drums=mt-verse', MT_RIFF, MT_RIFF, MT_RIFF, '@Intro.4']),
        block('Chorus', { beat: 'mt-chorus' }, [
          restFirst('Em | B2:16 ; chords=E2+B2:16 ; bass=E1:2*8', 4),
          'C | C3:16 ; chords=C3+G3:16 ; bass=C2:2*8',
          'G | D3:16 ; chords=G2+D3:16 ; bass=G1:2*8',
          'D | A2:16 ; chords=D3+A3:16 ; bass=D2:2*8',
          'Em | B2:16 ; chords=E2+B2:16 ; bass=E1:2*8', '@Chorus.2',
          'F | A2:8 C3:8 ; chords=F2+C3:16 ; bass=F1:2*8',
          'Bb | Bb2:16 ; chords=Bb2+F3:16 ; bass=Bb1:2*8 ; drums=tom-run'
        ]),
        block('Break', { beat: 'mt-break' }, [
          restFirst('Em | E2:6 -:2 F2:6 -:2 ; chords=E2+B2:6 -:2 F2+C3:6 -:2 ; bass=E1:1*6 -:2 F1:1*6 -:2', 4),
          'Em | E2:6 -:2 F2:6 -:2 ; chords=E2+B2:6 -:2 F2+C3:6 -:2 ; bass=E1:1*6 -:2 F1:1*6 -:2',
          'Em | E2:6 -:2 Bb2:6 -:2 ; chords=E2+B2:6 -:2 Bb2+F3:6 -:2 ; bass=E1:1*6 -:2 Bb1:1*6 -:2',
          '@Break.3 ; drums=snare-roll'
        ]),
        block('Solo', { beat: 'mt-solo' }, [
          restFirst('Em | E3:1 F3:1 G3:1 A3:1 B3:1 A3:1 G3:1 F3:1 E3:8 ; chords=(E2+B2:1 -:1)*8 ; bass=E1:1*16', 4),
          'C | C3:1 E3:1 G3:1 C4:1 B3:1 G3:1 E3:1 C3:1 G3:8 ; chords=(C3+G3:1 -:1)*8 ; bass=C2:1*16',
          'G | D3:1 G3:1 B3:1 D4:1 B3:1 G3:1 D3:1 B2:1 D3:8 ; chords=(G2+D3:1 -:1)*8 ; bass=G1:1*16',
          'D | A3:1 F#3:1 D3:1 F#3:1 A3:1 D4:1 E4:2 D4:4 A3:4 ; chords=(D3+A3:1 -:1)*8 ; bass=D2:1*16',
          'Em | E4:16 ; chords=(E2+B2:1 -:1)*8 ; bass=E1:1*16',
          'C | C4:1 B3:1 A3:1 G3:1 F3:1 E3:1 F3:1 G3:1 A3:8 ; chords=(C3+G3:1 -:1)*8 ; bass=C2:1*16',
          'F | F3:1 A3:1 C4:1 F3:1 A3:1 C4:1 F3:1 A3:1 C4:8 ; chords=(F2+C3:1 -:1)*8 ; bass=F1:1*16',
          'Bb | Bb3:2 A3:2 G3:2 F3:2 E3:8 ; chords=(Bb2+F3:1 -:1)*8 ; bass=Bb1:1*16 ; drums=tom-run'
        ]),
        block('End', { beat: 'mt-verse' }, [
          restFirst(MT_RIFF, 4), '@Intro.2', '@Intro.3',
          'Em | E2:12 -:4 ; chords=E2+B2:12 -:4 ; bass=E1:1*12 -:4 ; drums=tom-run'
        ])
      ]),

      // Game loop: C major at 150.1 (5 frames a step). A 2-bar bouncy idea
      // with one leap up, again over the flat seventh with its end changed;
      // bars 7 and 8 climb and stop a step under the first note, so the loop
      // joins. B answers over vi, IV, V, I. Chords on the beats, an octave
      // bouncing Bass; the fill ends A. The scene's way (SND-028; D0k,
      // 9 December 2026): B's first long note of each bar flutters on and
      // off (2 frames on, 1 off), and three phrase ends fall away quickly
      // (a tone slide of 2 periods a frame, the pitch going down).
      tune('gameLoop', {
        key: 'C', tempo: 150, kit: 'chipKit',
        fill: { bass: 'walking', chords: 'stabs' },
        sounds: { tune: 'leadPlain3', chords: 'padArp2', bass: 'bassArp7' },
        marks: { flutter: { onOff: { on: 2, off: 1 } }, fall: { toneSlide: { delay: 1, step: 2 } } },
        order: ['A', 'B'], loop: 'A'
      }, [
        block('A', { beat: 'game-1', chords: '(c:3 -:1)*4' }, [
          'C | C5:1 -:1 E5:1 -:1 G5:2 E5:2 C6:2 -:2 G5:2 E5:2 ; bass=(C2:2 C3:2)*4',
          'C | E5:2 D5:2 C5:4 E5:2 D5:2 G5:4!fall ; bass=(C2:2 C3:2)*4',
          'Bb | Bb4:1 -:1 D5:1 -:1 F5:2 D5:2 Bb5:2 -:2 F5:2 D5:2 ; bass=(Bb1:2 Bb2:2)*4',
          'F | C5:2 A4:2 F4:4 A4:2 C5:2 F5:4!fall ; bass=(F1:2 F2:2)*4',
          '@A.1', '@A.2',
          'Bb | D5:2 C5:2 Bb4:4 F4:2 G4:2 A4:2 Bb4:2 ; bass=(Bb1:2 Bb2:2)*4',
          'G | G4:2 A4:2 B4:2 C5:2 D5:4 B4:4 ; bass=(G1:2 G2:2)*4 ; drums=snare-roll'
        ]),
        block('B', { beat: 'game-1', chords: '(c:3 -:1)*4' }, [
          'Am | A5:4!flutter G5:2 E5:2 C5:4 E5:4 ; bass=(A1:2 A2:2)*4',
          'F | F5:4!flutter E5:2 C5:2 A4:4 C5:4 ; bass=(F1:2 F2:2)*4',
          'G | G5:4!flutter F5:2 D5:2 B4:4 D5:4 ; bass=(G1:2 G2:2)*4',
          'C | E5:2 D5:2 C5:4 G4:4!fall -:4 ; bass=(C2:2 C3:2)*4',
          '@B.1', '@B.2',
          'G | G5:2 A5:2 B5:2 G5:2 D5:4 F5:4 ; bass=(G1:2 G2:2)*4',
          'G | G4:2 A4:2 B4:2 C5:2 D5:4 B4:4 ; bass=(G1:2 G2:2)*4'
        ])
      ]),

      // The four-chord pop song: C major at 107.2 (7 frames a step); I V vi
      // IV a bar each, the turn vi IV I V in B. Chord notes on steps 1 and
      // 9, the high point in the third or fourth bar of each four; a root
      // Bass on beats 1 and 3 with a pickup a step from the next root.
      tune('fourChordPop', {
        key: 'C', tempo: 120, kit: 'rockKit',   // 120 bpm: D0k, 6 December 2026
        fill: { bass: 'rootFifth', chords: 'held' },
        sounds: { tune: 'leadPlain3', chords: 'padArp3', bass: 'bassPlain1' },
        order: ['A', 'B'], loop: 'A'
      }, [
        block('A', { beat: 'rock-1', chords: '(c:3 -:1)*4' }, [
          'C | G4:2 C5:2 C5:2 D5:2 E5:4 C5:4 ; bass=C2:8 C2:6 A1:2',
          'G | D5:4 B4:2 G4:2 D5:6 -:2 ; bass=G1:8 G1:6 B1:2',
          'Am | C5:2 E5:2 A5:6 G5:2 E5:4 ; bass=A1:8 A1:6 G1:2',
          'F | F5:4 E5:2 D5:2 C5:6 -:2 ; bass=F1:8 F1:6 B1:2',
          '@A.1',
          'G | D5:4 B4:2 G4:2 B4:4 D5:4 ; bass=G1:8 G1:6 B1:2',
          'Am | E5:2 A5:2 C6:6 B5:2 A5:4 ; bass=A1:8 A1:6 G1:2',
          'F | A5:4 F5:4 C5:8 ; bass=F1:8 F1:6 G1:2'
        ]),
        block('B', { beat: 'rock-1', chords: '(c:3 -:1)*4' }, [
          'Am | A4:2 A4:2 C5:2 E5:2 -:2 D5:2 C5:2 E5:2 ; bass=A1:8 A1:6 G1:2',
          'F | F5:4 E5:2 C5:2 A4:6 -:2 ; bass=F1:8 F1:6 B1:2',
          'C | G4:2 G4:2 C5:2 E5:2 -:2 D5:2 E5:2 G5:2 ; bass=C2:8 C2:6 A1:2',
          'G | G5:4 F5:2 D5:2 B4:6 -:2 ; bass=G1:8 G1:6 B1:2',
          '@B.1',
          'F | F5:4 A5:4 C6:6 -:2 ; bass=F1:8 F1:6 B1:2',
          'C | C6:4 G5:2 E5:2 G5:4 E5:4 ; bass=C2:8 C2:6 A1:2',
          'G | D5:8 B4:4 D5:4 ; bass=G1:8 G1:6 B1:2 ; drums=snare-roll'
        ])
      ])
    ],

    // The next batch in the starter list's order, written the same way, for
    // marking before they join the list above: Demo tune. It follows its style's lesson
    // recipe in the songwriting research (key, tempo, chords, bass habit,
    // drums, melody shape); the B part is our own answer to it.
    awaiting: [
      // Demo tune: A minor at 125.05 (6 frames a step). Arpeggio chords held
      // a bar (the Chords play a chord one note a frame), a buzz bass in
      // octave jumps, two long notes a bar climbing from the root to the
      // fifth, then quick runs down to the E chord's G#. B answers over
      // i, bVI, bIII, bVII, higher, and ends on E again so the loop joins.
      // The scene's way (SND-028; D0k, 9 December 2026): the lead glides
      // into each long note, 8 steps or more, from the one before
      // (portamento, 6 periods a frame; on every note the song's PT3 on the
      // 128K needed more than its 31 samples, measured), and its
      // Slow fading lead plays its fade as a volume slide, a level down on
      // the frames it fell on, so every frame is as loud as before.
      tune('demoTune', {
        key: 'Am', tempo: 125, kit: 'chipKit',
        fill: { bass: 'octaves', chords: 'pulse' },
        sounds: { tune: 'leadPlain9', chords: 'padArp8', bass: 'bassBuzz8' },
        own: { sounds: { tune: { name: 'Slow fading lead', sound: { volume: new Array(50).join('C') + '|C', fade: 2,
          volumeSlide: new Array(50).fill(0).map(function (v, i) { return [7, 15, 23, 31, 39, 47].indexOf(i) === -1 ? 0 : -1; }) } } } },
        marks: { glide: { portamento: { delay: 1, step: 6 } } },
        order: ['A', 'B'], loop: 'A'
      }, [
        block('A', { beat: 'break-2', chords: 'c:16' }, [
          'Am | A4:8!glide B4:8!glide ; bass=(A1:2 A2:2)*4',
          'F | C5:12!glide A4:4 ; bass=(F1:2 F2:2)*4',
          'G | B4:8!glide D5:8!glide ; bass=(G1:2 G2:2)*4',
          'E | E5:14!glide -:2 ; bass=(E1:2 E2:2)*4',
          '@A.1', '@A.2',
          'G | D5:6 G5:2 F5:1 E5:1 D5:1 C5:1 B4:1 A4:1 G4:1 A4:1 ; bass=(G1:2 G2:2)*4',
          'E | B4:1 C5:1 B4:1 A4:1 G#4:4 -:8 ; bass=(E1:2 E2:2)*4'
        ]),
        block('B', { beat: 'break-2', chords: 'c:16' }, [
          'Am | E5:8!glide A5:8!glide ; bass=(A1:2 A2:2)*4',
          'F | A5:4 G5:2 F5:2 C5:8!glide ; bass=(F1:2 F2:2)*4',
          'C | E5:8!glide G5:8!glide ; bass=(C2:2 C3:2)*4',
          'G | D5:12!glide B4:2 D5:2 ; bass=(G1:2 G2:2)*4',
          '@B.1',
          'F | C6:8!glide A5:4 F5:4 ; bass=(F1:2 F2:2)*4',
          'G | B5:2 A5:1 G5:1 F5:1 E5:1 D5:1 C5:1 B4:2 G4:2 B4:2 D5:2 ; bass=(G1:2 G2:2)*4',
          'E | E5:1 D5:1 C5:1 B4:1 G#4:4 E4:4 -:4 ; bass=(E1:2 E2:2)*4 ; drums=snare-roll'
        ])
      ]),
    ],

    // The third batch in the starter list's order, written the same way and
    // kept apart for their own marks: Sci-fi, Drum and bass and Italo disco.
    awaiting3: [
      // Sci-fi: A minor at 93.8 (8 frames a step). A drone of steady roots;
      // bars 1 to 4 only a soft blip on beats 1 and 3, then the Sci-fi pulse with
      // the airlock marking the change. The Tune comes in at bar 3: held
      // notes that slide in, a leap up a fifth, slow steps down, and Bb as
      // the one strange note in bar 6. B holds the drone a bar at a time
      // under wider leaps and a long silence, the airlock on its first beat.
      tune('sciFi', {
        key: 'Am', tempo: 93.8, kit: 'scifiKit',
        fill: { bass: 'steady', chords: 'held' },
        sounds: { tune: 'leadArp4', chords: 'padArp4', bass: 'bassBuzz2' },
        beats: {
          'sci-fi-build': { bars: 8, lines: {
            kick: rep('................', 4) + rep('X.......X.......', 4),
            snare: rep('................', 4) + rep('....X.......X...', 4),
            hat: rep('o.......o.......', 4) + rep('xxxxxxxxxxxxxxxx', 4),
            crash: rep('.', 64) + 'X' + rep('.', 63)
          } },
          'sci-fi-change': { bars: 8, lines: {
            kick: rep('X.......X.......', 8),
            snare: rep('....X.......X...', 8),
            hat: rep('xxxxxxxxxxxxxxxx', 8),
            crash: 'X' + rep('.', 127)
          } },
          'laser-fill': { lines: { kick: 'X.......X.......', snare: '....X...X.x.xxXX', hat: 'xxxxxxxx........' } }
        },
        order: ['A', 'B'], loop: 'A'
      }, [
        block('A', { beat: 'sci-fi-build', chords: 'c:16' }, [
          'Am | -:16 ; bass=A1:4*4',
          'Bb | -:16 ; bass=Bb1:4*4',
          'Am | A4:4 E5:12 ; bass=A1:4*4',
          'G | D5:16 ; bass=G1:4*4',
          'Am | C5:16 ; bass=A1:4*4',
          'Bb | Bb4:12 -:4 ; bass=Bb1:4*4',
          'Am | A4:4 E5:12 ; bass=A1:4*4',
          'G | D5:8 B4:8 ; bass=G1:4*4'
        ]),
        block('B', { beat: 'sci-fi-change', chords: 'c:16' }, [
          'F | C5:4 A5:12 ; bass=F1:16',
          'F | G5:8 F5:8 ; bass=F1:16',
          'Am | E5:16 ; bass=A1:16',
          'Am | -:16 ; bass=A1:16',
          'F | F4:4 C5:4 A5:8 ; bass=F1:16',
          'F | G5:4 F5:4 E5:8 ; bass=F1:16',
          'Bb | F5:8 D5:8 ; bass=Bb1:16',
          'G | D5:12 -:4 ; bass=G1:16 ; drums=laser-fill'
        ])
      ]),

      // Drum and bass (genre-rewrites.md, 9 December 2026): D minor at 174
      // bpm, i VI iv V (Dm Bb Gm A, two bars each); 56 bars: Intro 8, Drop
      // 16, Break 8, Drop 16, Outro 8, repeating from the first Drop. The
      // reese is the Buzz chorus (the song's one buzz: the buzz and a tone a
      // little apart, beating slowly) in long notes a bar or half a bar,
      // moving slowly; the scene's way (SND-028; D0k, 9 December 2026):
      // the second note of each pair of bars sinks as it holds (a buzz
      // slide, a period every 2 frames, the showcase). In the intro, before
      // the reese, the Bass is one short low root on each bar's first beat
      // (Fill for me's tests need the Bass in every bar). The Cold pad
      // holds each chord, its arpeggio slow, and stabs it on the offbeats in
      // the first half of each fill bar; it rests for each section's first
      // beat, where the crash takes its channel and rings. The Soft lead is sparse: a short
      // answer at the end of every fourth bar of the drops and the intro, a
      // whole motif in the break. Chip kit, the two-step break: kick on 1
      // and the 'and' of 3, snare on 2 and 4, ghost snares, a hat on every
      // sixteenth between them; the intro's first four bars hats and snare
      // only, the outro's last four;
      // the break half the drums (Drum and bass 1: no ghosts, eighth hats);
      // Night pursuit's crash on each section start, alone on its first
      // beat (its falling tone the kick there), and a fill every 8 bars.
      tune('drumAndBass', {
        key: 'Dm', tempo: 174, kit: 'chipKit',
        fill: { bass: 'rolling', chords: 'held' },
        sounds: { tune: 'softLead', chords: 'coldPad', bass: 'buzzChorus' },
        marks: { sink: { buzzSlide: { delay: 2, step: 1 } } },
        // Night pursuit's crash, the song's own copy: its falling tone is the
        // kick on the section's first beat, where it rings alone.
        own: { drums: [framed('crash', 'Crash', 'cymbal', 'FEEEDDDCCCBBBAAA99988877654', [147, 98, 65], [null, null, 1].concat(new Array(24).fill(1)))] },
        beats: {
          'dnb-intro': accentAlone(sectionBeat({
            kick: rep('................', 4) + rep('X.........X.....', 4),
            snare: rep('....X.......X...', 4) + rep('....X..o....X.o.', 4),
            hat: rep('.xxx.xxx.xxx.xxx', 4) + rep('.xxx.xx.xx.x.x.x', 4)
          }), 4),
          'dnb-drop': accentAlone(sectionBeat({
            kick: rep('X.........X.....X.........X.....', 8),
            snare: rep('....X..o....X.o.....X..o.o..X...', 8),
            hat: rep('.xxx.xx.xx.x.x.x.xxx.xx.x..x.xxx', 8)
          }, 16), 4),
          'dnb-outro': accentAlone(sectionBeat({
            kick: rep('X.........X.....', 4) + rep('................', 4),
            snare: rep('....X..o....X.o.', 4) + rep('....X.......X...', 4),
            hat: rep('.xxx.xx.xx.x.x.x', 4) + rep('.xxx.xxx.xxx.xxx', 4)
          }), 4),
          'dnb-fill': { lines: { kick: 'X.........X.....', snare: '....X..o.o.xXxXX', hat: '.xxx.xx.x.......' } },
          'dnb-break-in': { lines: { crash: 'X...............', kick: '..........X.....', snare: '....X.......X...', hat: '....x.x.x.x.x.x.' } }
        },
        order: ['Intro', 'Drop', 'Break', 'Drop', 'Outro'], loop: 'Drop'
      }, [
        block('Intro', { beat: 'dnb-intro', chords: 'c:16' }, [
          'Dm | -:16 ; chords=-:4 c:12 ; bass=D2:4 -:12',
          'Dm | -:16 ; bass=D2:4 -:12',
          'Bb | -:16 ; bass=Bb1:4 -:12',
          'Bb | -:8 F5:4 D5:4 ; bass=Bb1:4 -:12',
          'Gm | -:16 ; bass=G1:4 -:12',
          'Gm | -:16 ; bass=G1:4 -:12',
          'A | -:16 ; bass=A1:4 -:12',
          'A | -:8 E5:4 C#5:4 ; chords=(-:2 c:2)*2 -:8 ; bass=A1:4 -:12 ; drums=dnb-fill'
        ]),
        block('Drop', { beat: 'dnb-drop', chords: 'c:16' }, [
          'Dm | -:16 ; chords=-:4 c:12 ; bass=D2:16',
          'Dm | -:16 ; bass=D2:8 C2:8!sink',
          'Bb | -:16 ; bass=Bb1:16',
          'Bb | -:8 A5:4 F5:4 ; bass=Bb1:8 A1:8!sink',
          'Gm | -:16 ; bass=G1:16',
          'Gm | -:16 ; bass=G1:8 Bb1:8!sink',
          'A | -:16 ; bass=A1:16',
          'A | -:8 C#6:4 A5:4 ; chords=(-:2 c:2)*2 -:8 ; bass=A1:12!sink -:4 ; drums=dnb-fill',
          '@Drop.1 ; chords=c:16', '@Drop.2', '@Drop.3',
          'Bb | -:8 D6:4 A5:4 ; bass=Bb1:8 A1:8!sink',
          '@Drop.5', '@Drop.6', '@Drop.7',
          'A | -:8 E6:4 C#6:4 ; chords=(-:2 c:2)*2 -:8 ; bass=A1:12!sink -:4 ; drums=dnb-fill'
        ]),
        block('Break', { beat: 'dnb-1', chords: 'c:16' }, [
          'Dm | A5:6 F5:2 D5:8 ; chords=-:4 c:12 ; bass=D2:16 ; drums=dnb-break-in',
          'Dm | E5:4 F5:4 A5:8 ; bass=D2:16',
          'Bb | D6:12 C6:2 Bb5:2 ; bass=Bb1:16',
          'Bb | A5:8 F5:8 ; bass=Bb1:16',
          'Gm | G5:6 Bb5:2 D6:8 ; bass=G1:16',
          'Gm | C6:4 Bb5:4 G5:8 ; bass=G1:16',
          'A | A5:6 C#6:2 E6:8 ; bass=A1:16',
          'A | C#6:8 -:8 ; chords=(-:2 c:2)*2 -:8 ; bass=A1:12!sink -:4 ; drums=dnb-fill'
        ]),
        block('Outro', { beat: 'dnb-outro', chords: 'c:16' }, [
          'Dm | -:16 ; chords=-:4 c:12 ; bass=D2:16',
          'Dm | -:16 ; bass=D2:8 C2:8!sink',
          'Bb | -:16 ; bass=Bb1:16',
          'Bb | -:8 A5:4 F5:4 ; bass=Bb1:8 A1:8!sink',
          'Gm | -:16 ; bass=G1:4 -:12',
          'Gm | -:16 ; bass=G1:4 -:12',
          'A | -:16 ; bass=A1:4 -:12',
          'A | -:8 E5:4 C#5:4 ; chords=(-:2 c:2)*2 -:8 ; bass=A1:4 -:12 ; drums=dnb-fill'
        ])
      ]),

      // Italo disco: A minor at 125.05 (6 frames a step). A 2-bar hook of
      // short repeated notes that jumps up an octave on its last note,
      // played four times and moved to each pair of chords; the fourth time
      // lands on the chord's root instead. An octave pulse on the Bass, a
      // bright held chord, Disco 2. B climbs over IV, V and i and turns on
      // E (V) back to A minor.
      tune('italoDisco', {
        key: 'Am', tempo: 125, kit: 'synthwaveKit',
        fill: { bass: 'octaves', chords: 'pulse' },
        sounds: { tune: 'leadPlain7', chords: 'padArp6', bass: 'bassBuzz2' },
        beats: {
          'disco-fill': { lines: { kick: 'X...X...X...X...', snare: '........x.x.xxXX', clap: '....X...........', hat: 'xoxoxoxo........' } }
        },
        order: ['A', 'B'], loop: 'A'
      }, [
        block('A', { beat: 'disco-2', chords: 'c:16' }, [
          'Am | A4:1 -:1 A4:1 -:1 C5:2 A4:2 E5:2 E5:2 -:2 C5:2 ; bass=(A1:2 A2:2)*4',
          'Dm | D5:2 D5:2 F5:2 D5:2 A4:2 -:2 A5:4 ; bass=(D2:2 D3:2)*4',
          'G | B4:1 -:1 B4:1 -:1 D5:2 B4:2 G5:2 G5:2 -:2 D5:2 ; bass=(G1:2 G2:2)*4',
          'C | C5:2 C5:2 E5:2 C5:2 G4:2 -:2 G5:4 ; bass=(C1:2 C2:2)*4',
          '@A.1', '@A.2', '@A.3',
          'C | C5:2 C5:2 E5:2 C5:2 G4:2 -:2 C5:4 ; bass=(C1:2 C2:2)*4'
        ]),
        block('B', { beat: 'disco-2', chords: 'c:16' }, [
          'F | A5:4 G5:2 F5:2 C5:6 -:2 ; bass=(F1:2 F2:2)*4',
          'G | B5:4 A5:2 G5:2 D5:6 -:2 ; bass=(G1:2 G2:2)*4',
          'Am | C6:4 B5:2 A5:2 -:2 E5:2 A5:4 ; bass=(A1:2 A2:2)*4',
          'Am | A5:4 E5:2 C5:2 A4:4 -:4 ; bass=(A1:2 A2:2)*4',
          '@B.1', '@B.2',
          'E | B5:4 G#5:2 E5:2 -:2 B4:2 E5:4 ; bass=(E1:2 E2:2)*4',
          'E | E5:2 E5:2 E5:2 -:2 B4:2 -:2 G#4:4 ; bass=(E1:2 E2:2)*4 ; drums=disco-fill'
        ])
      ])
    ],

    // The fourth batch, the last starters in the list's order with no tune,
    // kept apart for their own marks: Blues and Lo-fi beats. A chord may be a seventh chord ('A7', 'Cmaj7', 'Em7'):
    // the Chords play its four notes.
    awaiting4: [
      // Blues: an 8-bar blues in A at 90.9 (11 frames a step), 12 steps a
      // bar (3 a beat, the shuffle). Dominant sevenths A7, E7, D7; the
      // Boogie on the Bass (root, third, fifth, sixth); the Tune in
      // long-short pairs with the blue notes (C over A7, the flat fifth):
      // a call in bars 1 and 2, a like call in 3 and 4, the call again in
      // 5 and 6, an answer landing on A. Chords on the shuffle, the Shuffle
      // beat. B is the second half of a twelve-bar, higher.
      tune('blues', {
        key: 'A', tempo: 90.9, steps: 3, kit: 'rockKit',
        fill: { bass: 'boogie', chords: 'held' },
        sounds: { tune: 'leadArp4', chords: 'padPlain3', bass: 'bassBuzz8' },
        beats: {
          'shuffle-fill': { steps: 12, lines: { kick: 'X.....X.....', snare: '...X..x.xXxX', hat: 'x.xx.x......' } }
        },
        order: ['A', 'B'], loop: 'A'
      }, [
        block('A', { beat: 'shuffle', chords: '(c:2 -:1)*4' }, [
          'A7 | C5:2 C#5:1 E5:2 A4:1 C5:2 A4:1 -:3 ; bass=A1:3 C#2:3 E2:3 F#2:3',
          'E7 | B4:2 G4:1 A4:3 -:6 ; bass=E1:3 G#1:3 B1:3 C#2:3',
          'D7 | C5:2 D5:1 F#5:2 A5:1 C6:2 A5:1 -:3 ; bass=D2:3 F#2:3 A2:3 B2:3',
          'D7 | A5:2 F#5:1 D5:3 -:6 ; bass=D2:3 F#2:3 A2:3 B2:3',
          '@A.1', '@A.2',
          'A7 | E5:2 Eb5:1 D5:2 C5:1 A4:2 C5:1 A4:3 ; bass=A1:3 C#2:3 E2:3 F#2:3',
          'E7 | A4:9 -:3 ; bass=E1:3 G#1:3 B1:3 C#2:3'
        ]),
        block('B', { beat: 'shuffle', chords: '(c:2 -:1)*4' }, [
          'D7 | A5:2 C6:1 A5:2 F#5:1 D5:2 C5:1 A4:3 ; bass=D2:3 F#2:3 A2:3 B2:3',
          'D7 | C5:2 D5:1 F#5:2 A5:1 -:6 ; bass=D2:3 F#2:3 A2:3 B2:3',
          'A7 | E5:2 G5:1 A5:2 C6:1 A5:2 G5:1 E5:3 ; bass=A1:3 C#2:3 E2:3 F#2:3',
          'A7 | C5:2 C#5:1 A4:3 -:6 ; bass=A1:3 C#2:3 E2:3 F#2:3',
          'E7 | B4:2 D5:1 E5:2 G#5:1 B5:6 ; bass=E1:3 G#1:3 B1:3 C#2:3',
          'D7 | A5:2 F#5:1 D5:2 C5:1 A4:6 ; bass=D2:3 F#2:3 A2:3 B2:3',
          '@A.7',
          'E7 | E5:2 D5:1 B4:2 G#4:1 E4:3 -:3 ; bass=E1:3 G#1:3 B1:3 C#2:3 ; drums=shuffle-fill'
        ])
      ]),

      // Lo-fi beats: C major at 77.0 (13 frames a step), 12 steps a bar (3
      // a beat, swung). Seventh chords ii7, V7, Imaj7, vi7 held a bar, four
      // notes each; two or three Tune notes a bar, each the chord's seventh
      // or ninth, mostly a rest on the first step; bars 5 to 8 repeat 1 to 4
      // with one note changed. A soft Bass on root and fifth, Lo-fi swing.
      // B turns Imaj7, vi7, ii7, V7 higher, the same idea each bar.
      tune('lofiBeats', {
        key: 'C', tempo: 77, steps: 3, kit: 'lofiKit',
        fill: { bass: 'rootFifth', chords: 'held' },
        sounds: { tune: 'leadArp2', chords: 'padPlain2', bass: 'bassPlain1' },
        beats: {
          // Ends on the beat's soft hat, so the hiss at the loop's start is as the first time (the .xay plays it exactly).
          'lofi-fill': { steps: 12, lines: { kick: 'X.....x.X...', snare: '...X..o.oxX.', hat: 'x.ox.o.....o' } }
        },
        order: ['A', 'B'], loop: 'A'
      }, [
        block('A', { beat: 'lofi-swing', chords: 'c:12' }, [
          'Dm7 | -:2 E5:1 C5:6 -:3 ; bass=D2:6 A1:6',
          'G7 | -:3 F5:2 A5:1 F5:6 ; bass=G1:6 D2:6',
          'Cmaj7 | -:2 D5:1 B4:9 ; bass=C2:6 G1:6',
          'Am7 | -:3 G4:2 B4:1 G4:3 -:3 ; bass=A1:6 E2:6',
          '@A.1', '@A.2', '@A.3',
          'Am7 | -:3 G4:2 B4:1 D5:3 -:3 ; bass=A1:6 E2:6'
        ]),
        block('B', { beat: 'lofi-swing', chords: 'c:12' }, [
          'Cmaj7 | -:2 G5:1 B5:6 -:3 ; bass=C2:6 G1:6',
          'Am7 | -:2 E5:1 G5:6 -:3 ; bass=A1:6 E2:6',
          'Dm7 | -:2 A5:1 C6:6 -:3 ; bass=D2:6 A1:6',
          'G7 | -:2 F5:1 A5:3 G5:3 -:3 ; bass=G1:6 D2:6',
          '@B.1', '@B.2',
          'Dm7 | -:2 A5:1 E6:6 -:3 ; bass=D2:6 A1:6',
          'G7 | -:2 F5:1 D5:3 B4:6 ; bass=G1:6 D2:6 ; drums=lofi-fill'
        ])
      ])
    ]
  };
})();
