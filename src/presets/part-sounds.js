// SPDX-License-Identifier: CC0-1.0
// The four parts' sounds before the user chooses any (Simple slice 3), and
// the earlier ones kept for songs saved before (the Band set's Flute,
// Electric piano, Bass guitar (picked) and the Rock kit, as docs/design/
// presets/real-instruments.md writes them). The kits Change kit offers (Simple slice
// 4): the Rock kit (real-instruments.md 4.1), the Chip kit (chip-classics.md
// 7), and the Synthwave and Darkwave kits (synthwave-darkwave.md). This
// sound data is CC0 1.0: it becomes part of users' songs
// (docs/09-licensing.md). The Sounds stage (slice 5) lets each part have
// another sound.
//
// A part's sound is stored in the one sound form, the lane form (FMT-032;
// docs/02-architecture.md, "The one sound form"), at the 128K's clock, with
// the settings it was made with as its labels: volume levels in hex with '|'
// before the part that loops, a fade (frames a step after the note ends), an
// optional vibrato and noise on some frames of each note. A drum is its frames, each
// with a level, a pitch in Hz (null: no tone) and a noise period (null:
// none), and the planner's role for it (who keeps the noise and the
// channel when two drums meet: planner-rules.md 2). Drums are named by what
// they are (kick, snare, hat...), the same in every kit, so Change kit keeps
// the rhythm. Loaded at start-up: the Write stage plays these from the
// first click, and a saved song may use any kit.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var presets = App.presets = App.presets || {};

  function hexLevels(text) { return text.split('').map(function (c) { return parseInt(c, 16); }); }

  // A drum from its id, name, planner role, levels, its pitch at each frame
  // and its noise at each frame.
  function drum(id, name, role, levels, hz, noise) {
    return {
      id: id, name: name, role: role,
      frames: hexLevels(levels).map(function (level, age, all) {
        return { level: level, hz: hz(age, all.length), noise: noise(age, all.length) };
      })
    };
  }
  var none = function () { return null; };
  var always = function (v) { return function () { return v; }; };
  var first = function (v, frames) { return function (age) { return age < (frames || 1) ? v : null; }; };
  // A pitch gliding from one frequency to another over `over` frames (in
  // equal steps of pitch), then held.
  var glide = function (from, to, over) {
    return function (age) { return from * Math.pow(to / from, Math.min(age, over) / over); };
  };
  // A noise period moving from one value to another over the drum's frames.
  var noiseRamp = function (from, to) {
    return function (age, n) { return from + Math.round((to - from) * age / Math.max(1, n - 1)); };
  };

  // Each kit: its drums in the order of the grid's rows, and `main`, the
  // rows shown before Show more [A: the rows board desktop-19 shows for
  // the Rock kit; for the others, the drums their beats use most].
  var kits = {
    rock: {
      id: 'rock', name: 'Rock kit', main: ['kick', 'snare', 'hat', 'clap', 'crash'],
      drums: [
        // About 180 Hz falling to about 50 Hz over 5 frames, then held; noise 12 on frame 0.
        drum('kick', 'Kick', 'kick', 'FFDB852', function (age) { return 180 * Math.pow(50 / 180, Math.min(age, 4) / 4); }, first(12)),
        // Tone on frames 0 and 1 only, about 200 Hz falling to 150 Hz; noise 7 throughout.
        drum('snare', 'Snare', 'snare', 'FEDB97531', function (age) { return age === 0 ? 200 : age === 1 ? 150 : null; }, always(7)),
        drum('hat', 'Hi-hat', 'hat', 'C61', none, always(1)),
        // Two quick bursts, then the tail. A snare's role: it stands in for one.
        drum('clap', 'Clap', 'snare', 'F2F2E963', none, always(5)),
        // Noise 2, rising to 4 by the end.
        drum('crash', 'Crash', 'cymbal', 'FEDDCCBBAA99887766554433221', none, noiseRamp(2, 4)),
        drum('openHat', 'Open hi-hat', 'hat', 'CBA98765432', none, always(1)),
        // The high tone (about 5 kHz) gives the "ping".
        drum('ride', 'Ride', 'cymbal', 'D975432', always(5000), always(1)),
        drum('highTom', 'High tom', 'tom', 'FEDB9753', glide(220, 150, 7), first(10)),
        drum('lowTom', 'Low tom', 'tom', 'FEDCA8642', glide(140, 90, 8), first(14)),
        // Tone and noise on frame 0, tone on frame 1, about 800 Hz.
        drum('rim', 'Rim shot', 'snare', 'F8', always(800), first(3))
      ]
    },
    chip: {
      id: 'chip', name: 'Chip kit', main: ['kick', 'snare', 'hat', 'clap', 'crash'],
      // The Buzz kick needs the chip's one buzz, which a drum cannot have
      // yet (planner-rules.md 2): it comes with the first buzz sound.
      drums: [
        drum('kick', 'Chip kick', 'kick', 'FFDA74', glide(220, 45, 4), first(10)),
        drum('snare', 'Chip snare', 'snare', 'FEC97531', first(250, 2), always(6)),
        drum('hat', 'Closed hat', 'hat', 'C62', none, always(1)),
        drum('clap', 'Clap', 'snare', 'F3F3E964', none, always(5)),
        drum('crash', 'Crash', 'cymbal', 'FEDDCCBBAA9988776655443322', none, noiseRamp(2, 5)),
        drum('openHat', 'Open hat', 'hat', 'DBA9876543', none, always(1)),
        drum('noiseSnare', 'Noise snare', 'snare', 'FDB97531', none, noiseRamp(4, 8)),
        drum('highTom', 'High tom', 'tom', 'FDB97531', glide(300, 180, 7), first(8)),
        drum('lowTom', 'Low tom', 'tom', 'FDCA8642', glide(160, 90, 7), first(12)),
        // Rises two octaves over 5 frames [A: from 150 Hz; the design gives the rise only].
        drum('zapTom', 'Zap tom', 'tom', 'FEC963', glide(150, 600, 5), none)
      ]
    },
    synthwave: {
      id: 'synthwave', name: 'Synthwave kit', main: ['kick', 'snare', 'clap', 'hat', 'openHat'],
      drums: [
        drum('kick', 'Electro kick', 'kick', 'FFEC963', glide(180, 45, 5), first(12)),
        // Eleven frames near full, then silence: the gated tail.
        drum('snare', 'Gated snare', 'snare', 'FEEEEEEEEEE', first(220, 2), always(5)),
        drum('clap', 'Gated clap', 'snare', 'F3FEEEEEEE', none, always(4)),
        drum('hat', 'Sixteenth hat', 'hat', 'A4', none, always(1)),
        drum('openHat', 'Open hat', 'hat', 'CBA987', none, always(1)),
        // Falls an octave over 10 frames [A: from 200 Hz; the design gives the fall only].
        drum('highTom', 'Synth tom', 'tom', 'FEEDDCCBA98', glide(200, 100, 10), none),
        drum('riser', 'Riser', 'cymbal', '1234566789ABCDEF', none, noiseRamp(20, 2))
      ]
    },
    darkwave: {
      id: 'darkwave', name: 'Darkwave kit', main: ['kick', 'snare', 'ride', 'metal'],
      // The Reverse swell needs the chip's one buzz: it comes with the first buzz sound.
      drums: [
        drum('kick', 'Heavy kick', 'kick', 'FFEDB975', glide(140, 40, 6), first(14)),
        drum('snare', 'Cold snare', 'snare', 'FDDDDDDD', first(180), always(7)),
        drum('ride', 'Ride', 'cymbal', 'C987654', always(5000), always(1)),
        // Tone near 3 kHz with hiss: clanging, industrial.
        drum('metal', 'Metallic hit', 'tom', 'FC964', always(3000), always(2))
      ]
    },
    // The kits the more styles use (presets/real-instruments.md 4.2 and 4.3,
    // presets/more-styles.md 2.1 and 2.2). Each drum has the id of the drum
    // it stands for in a beat (kick, snare, hat...), so a beat plays on any
    // kit; a role the kit has no drum for plays as its nearest.
    orchestra: {
      id: 'orchestra', name: 'Orchestra percussion', main: ['kick', 'snare', 'hat', 'crash', 'lowTom'],
      drums: [
        drum('kick', 'Concert bass drum', 'kick', 'FEDCBA8642', glide(70, 45, 8), first(25)),
        // Tone on frame 0 only; the second peak is the snare wires.
        drum('snare', 'Orchestral snare', 'snare', 'FDB9B97531', first(220), always(5)),
        drum('hat', 'Tambourine', 'hat', 'E5C4', none, always(2)),
        drum('ride', 'Triangle', 'cymbal', 'E98877665544332211', always(4400), none),
        drum('crash', 'Cymbal clash', 'cymbal', 'FFEEDDCCBBAA9988776655443322', none, always(3)),
        // Starts two semitones high and settles over three frames.
        drum('lowTom', 'Timpani', 'tom', 'FFEDCBA98765432', glide(123, 110, 3), first(20, 2)),
        drum('rim', 'Wood block', 'snare', 'F71', always(1200), none),
        drum('metal', 'Gong', 'tom', '8ACDEEDDCCBBAA998877665544332211', glide(91, 90, 16), always(28))
      ]
    },
    hand: {
      id: 'hand', name: 'Hand percussion', main: ['kick', 'snare', 'hat', 'highTom', 'lowTom'],
      drums: [
        drum('kick', 'Bodhran', 'kick', 'FEC9642', glide(110, 80, 5), first(16)),
        drum('snare', 'Spoons', 'snare', 'F3', always(2000), always(2)),
        drum('hat', 'Shaker', 'hat', '58B4', none, always(1)),
        drum('ride', 'Tambourine', 'cymbal', 'E5C4', none, always(2)),
        drum('clap', 'Claves', 'snare', 'F71', always(1500), none),
        drum('highTom', 'Conga (high)', 'tom', 'FDA741', glide(330, 300, 5), none),
        drum('lowTom', 'Conga (low)', 'tom', 'FDB8531', glide(220, 190, 5), none),
        drum('rim', 'Bongo', 'snare', 'FB62', always(440), none),
        drum('metal', 'Cowbell', 'tom', 'FDB97531', always(560), none),
        drum('noiseSnare', 'Foot stomp', 'tom', 'FDA63', glide(90, 55, 4), first(22))
      ]
    },
    scifi: {
      id: 'scifi', name: 'Sci-fi kit', main: ['kick', 'snare', 'hat', 'crash'],
      drums: [
        drum('kick', 'Pulse kick', 'kick', 'FFDB97', glide(200, 50, 5), first(10)),
        // The tone falls two octaves over three frames: the "pew".
        drum('snare', 'Laser snare', 'snare', 'FEC9753', function (age) { return age < 3 ? 880 * Math.pow(0.25, age / 2) : null; }, always(5)),
        drum('hat', 'Blip hat', 'hat', 'A5', always(4000), none),
        drum('crash', 'Airlock', 'cymbal', '3579BCDDCB97531', none, noiseRamp(20, 4))
      ]
    },
    lofi: {
      id: 'lofi', name: 'Lo-fi kit', main: ['kick', 'snare', 'hat', 'clap', 'crash'],
      // Soft kick and dusty snare; every other role is the Rock kit's
      // (more-styles.md 2.2), added after the kits are made.
      drums: [
        drum('kick', 'Soft kick', 'kick', 'CB975', glide(120, 50, 4), none),
        drum('snare', 'Dusty snare', 'snare', 'B97654321', none, always(9))
      ]
    }
  };
  ['hat', 'clap', 'crash', 'openHat', 'ride', 'highTom', 'lowTom', 'rim'].forEach(function (id) {
    kits.lofi.drums.push(kits.rock.drums.filter(function (d) { return d.id === id; })[0]);
  });

  // The kits again, each drum re-voiced from the chip library: the library
  // drum named beside it, as the planner plays it at its own note, frame by
  // frame (a level, a pitch in hertz or none, a hiss period or none). A kit
  // holds no buzz, so only library drums without one are used. The earlier
  // kits above stay, for the songs that name them.
  function framed(id, name, role, levels, hz, noise) {
    return { id: id, name: name, role: role, frames: hexLevels(levels).map(function (level, age) { return { level: level, hz: hz[age], noise: noise[age] }; }) };
  }
  kits.rockKit = {
    id: 'rockKit', name: 'Rock kit', main: ['kick', 'snare', 'hat', 'clap', 'crash'],
    drums: [
      // kickToneHiss2
      framed('kick', 'Kick', 'kick', 'DDDCB9', [207.6, 155.7, 110, 87.3, 73.4, 69.3], [0, null, null, null, null, null]),
      // snareToneHiss1
      framed('snare', 'Snare', 'snare', 'EDB987', [232.9, 219.9, 207.6, null, 185, null], [0, 0, 0, 0, 0, 0]),
      // hatHiss6
      framed('hat', 'Hi-hat', 'hat', 'FEC', [null, null, null], [0, 0, 0]),
      // snareHiss2 (9ABBBB) before: its hiss swelled up (no harsh hiss in our own songs,
      // 8 December 2026); the nearest library drum by measure that falls away.
      // snareHiss3
      framed('clap', 'Clap', 'snare', 'BBBBAA', [null, null, null, null, null, null], [14, 14, 14, 14, 14, 14]),
      // hatHiss1 (DBBCCC) before: its hiss swelled up (no harsh hiss in our own songs,
      // 8 December 2026); the nearest library drum by measure that falls away.
      // hatHiss8
      framed('crash', 'Crash', 'cymbal', 'DDDCCC', [null, null, null, null, null, null], [0, 0, 0, 0, 0, 0]),
      // hatHiss3
      framed('openHat', 'Open hi-hat', 'hat', 'FB753', [null, null, null, null, null], [0, 0, 0, 0, 0]),
      // hatBuzz6
      framed('ride', 'Ride', 'cymbal', 'EDDCCB', [786.1, 786.1, 786.1, 786.1, 786.1, 786.1], [0, 0, 0, 0, 0, 0]),
      // kickToneHiss3
      framed('highTom', 'High tom', 'tom', 'FEDCA', [232.9, 195.8, 185, 164.7, 146.8], [8, null, null, null, null]),
      // kickArp6
      framed('lowTom', 'Low tom', 'tom', 'DDDD', [146.8, 116.5, 103.8, 87.3], [7, null, null, null]),
      // snareToneHiss9
      framed('rim', 'Rim shot', 'snare', 'F9', [null, 55], [0, 0])
    ]
  };
  kits.chipKit = {
    id: 'chipKit', name: 'Chip kit', main: ['kick', 'snare', 'hat', 'clap', 'crash'],
    drums: [
      // kickToneHiss4
      framed('kick', 'Chip kick', 'kick', 'EEDCB7', [261.4, 164.7, 116.5, 92.5, 77.8, 65.4], [0, null, null, null, null, null]),
      // snareBuzz6
      framed('snare', 'Chip snare', 'snare', 'EDCA87', [195.8, 195.8, null, null, null, null], [10, 10, 10, 10, 10, 10]),
      // hatHiss6
      framed('hat', 'Closed hat', 'hat', 'FEC', [null, null, null], [0, 0, 0]),
      // snareHiss3
      framed('clap', 'Clap', 'snare', 'BBBBAA', [null, null, null, null, null, null], [14, 14, 14, 14, 14, 14]),
      // hatArp7
      framed('crash', 'Crash', 'cymbal', 'CCCCBB', [null, null, null, null, null, null], [0, 0, 0, 0, 0, 0]),
      // hatHiss3
      framed('openHat', 'Open hat', 'hat', 'FB753', [null, null, null, null, null], [0, 0, 0, 0, 0]),
      // snareHiss4
      framed('noiseSnare', 'Noise snare', 'snare', 'CCBBAA', [null, null, null, null, null, null], [12, 12, 12, 12, 12, 12]),
      // kickArp7
      framed('highTom', 'High tom', 'tom', 'DDDDCB', [null, 494.8, 246.9, 246.9, 246.9, 246.9], [4, null, null, null, null, null]),
      // kickArp6
      framed('lowTom', 'Low tom', 'tom', 'DDDD', [146.8, 116.5, 103.8, 87.3], [7, null, null, null]),
      // kickArp1
      framed('zapTom', 'Zap tom', 'tom', 'DDDD18', [879.7, 1319.5, 439.8, 439.8, 439.8, 439.8], [null, null, null, null, null, null])
    ]
  };
  kits.synthwaveKit = {
    id: 'synthwaveKit', name: 'Synthwave kit', main: ['kick', 'snare', 'clap', 'hat', 'openHat'],
    drums: [
      // kickToneHiss1
      framed('kick', 'Electro kick', 'kick', 'EEDCBA', [185, 155.7, 87.3, 61.7, 55, 49], [14, null, null, null, null, null]),
      // snareToneHiss4
      framed('snare', 'Gated snare', 'snare', 'CCCBBB', [185, 146.8, 138.5, 130.9, 130.9, 130.9], [6, 6, 6, 6, 6, 6]),
      // snareHiss1
      framed('clap', 'Gated clap', 'snare', 'DCCBBB', [null, null, null, null, null, null], [0, 0, 0, 0, 0, 0]),
      // hatArp5
      framed('hat', 'Sixteenth hat', 'hat', 'F9', [null, null], [0, 0]),
      // hatHiss2, re-voiced (no harsh hiss in our own songs, 8 December 2026):
      // the library drum swells up to full (6 7 8 A B F); here the design's
      // falling shape (synthwave-darkwave.md: C B A 9 8 7), its peak at C
      // [A], under the kit's snare.
      framed('openHat', 'Open hat', 'hat', 'CBA987', [null, null, null, null, null, null], [1, 1, 1, 1, 1, 1]),
      // kickPlain2
      framed('highTom', 'Synth tom', 'tom', 'CCCCCC', [130.9, 116.5, 98, 92.5, 82.4, 73.4], [null, null, null, null, null, null]),
      // hatToneHiss1
      framed('riser', 'Riser', 'cymbal', 'DCCCCC', [195.8, 155.7, 130.9, null, null, null], [0, 0, 0, 0, 0, 0])
    ]
  };
  kits.darkwaveKit = {
    id: 'darkwaveKit', name: 'Darkwave kit', main: ['kick', 'snare', 'ride', 'metal'],
    drums: [
      // kickPlain5
      framed('kick', 'Heavy kick', 'kick', 'EEDB', [130.9, 69.3, 51.9, 46.2], [null, null, null, null]),
      // snareBuzz2
      framed('snare', 'Cold snare', 'snare', 'DDDB99', [174.5, 164.7, 155.7, null, 138.5, null], [0, 0, 0, 0, 0, 0]),
      // hatToneHiss6
      framed('ride', 'Ride', 'cymbal', 'FEDBA9', [494.8, 494.8, 494.8, 494.8, 494.8, 494.8], [0, 0, 0, 0, 0, 0]),
      // kickArp8
      framed('metal', 'Metallic hit', 'tom', 'ECCB', [1319.5, 989.6, 659.7, 1319.5], [null, null, null, null]),
      // The hat and the crash the kit gained for the Darkwave starter's
      // rigid drum machine (D0k, 9 December 2026; style-palettes.md 3.9):
      // hatHiss6, a short closed hiss falling away, and hatHiss8.
      framed('hat', 'Closed hat', 'hat', 'FEC', [null, null, null], [0, 0, 0]),
      framed('crash', 'Crash', 'cymbal', 'DDDCCC', [null, null, null, null, null, null], [0, 0, 0, 0, 0, 0])
    ]
  };
  kits.orchestraKit = {
    id: 'orchestraKit', name: 'Orchestra percussion', main: ['kick', 'snare', 'hat', 'crash', 'lowTom'],
    drums: [
      // kickToneHiss7
      framed('kick', 'Concert bass drum', 'kick', 'FEDDB', [174.5, 130.9, 77.8, 55, 46.2], [31, null, null, null, null]),
      // snareBuzz5
      framed('snare', 'Orchestral snare', 'snare', 'D99876', [130.9, 116.5, 87.3, null, null, null], [null, 10, 10, 10, 10, 10]),
      // hatHiss3
      framed('hat', 'Tambourine', 'hat', 'FB753', [null, null, null, null, null], [0, 0, 0, 0, 0]),
      // hatArp1
      framed('ride', 'Triangle', 'cymbal', 'EDCBA9', [931.4, 622.7, 622.7, 622.7, 622.7, 622.7], [0, 0, 0, 0, 0, 0]),
      // hatBuzz5
      framed('crash', 'Cymbal clash', 'cymbal', 'FBA987', [null, null, null, null, null, null], [0, 0, 0, 0, 0, 0]),
      // effectToneHiss5
      framed('lowTom', 'Timpani', 'tom', 'DDDCCC', [138.5, 138.5, 130.9, 123.4, 116.5, 116.5], [5, null, null, null, null, null]),
      // snareArp7
      framed('rim', 'Wood block', 'snare', 'DDD', [2358.2, 1561.1, 786.1], [0, 0, null]),
      // effectHiss2 (loud is good, D0k, 8 December 2026: put back after a day
      // as effectArp5, chosen for a cap since withdrawn; its hiss falls)
      framed('metal', 'Gong', 'tom', 'EEEEEEDDCCBBAA998877665544332211', [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    ]
  };
  kits.handKit = {
    id: 'handKit', name: 'Hand percussion', main: ['kick', 'snare', 'hat', 'highTom', 'lowTom'],
    drums: [
      // kickPlain8
      framed('kick', 'Bodhran', 'kick', 'EDC', [116.5, 92.5, 77.8], [null, null, null]),
      // hatArp5
      framed('snare', 'Spoons', 'snare', 'F9', [null, null], [0, 0]),
      // hatArp6 (CDE) before: its hiss swelled up (no harsh hiss in our own songs,
      // 8 December 2026); the nearest library drum by measure that falls away.
      // hatHiss6
      framed('hat', 'Shaker', 'hat', 'FEC', [null, null, null], [0, 0, 0]),
      // hatArp4
      framed('ride', 'Tambourine', 'cymbal', 'FC8', [null, null, null], [0, 0, 0]),
      // snareArp7
      framed('clap', 'Claves', 'snare', 'DDD', [2358.2, 1561.1, 786.1], [0, 0, null]),
      // kickBuzz7
      framed('highTom', 'Conga (high)', 'tom', 'EDB', [130.9, 110, 87.3], [null, null, null]),
      // kickArp4
      framed('lowTom', 'Conga (low)', 'tom', 'EDCBA9', [246.9, 219.9, 185, 155.7, 130.9, 110], [null, null, null, null, null, null]),
      // snareToneHiss9
      framed('rim', 'Bongo', 'snare', 'F9', [null, 55], [0, 0]),
      // kickArp2
      framed('metal', 'Cowbell', 'tom', 'FEDCBA', [786.1, 586.4, 465.7, 786.1, 586.4, 465.7], [0, 0, null, null, null, null]),
      // kickBuzz6
      framed('noiseSnare', 'Foot stomp', 'tom', 'FC6', [87.3, 87.3, 55], [null, null, null])
    ]
  };
  kits.scifiKit = {
    id: 'scifiKit', name: 'Sci-fi kit', main: ['kick', 'snare', 'hat', 'crash'],
    drums: [
      // kickBuzz4
      framed('kick', 'Pulse kick', 'kick', 'FFDB96', [261.4, 164.7, 116.5, 92.5, 77.8, 65.4], [14, null, null, null, null, null]),
      // snareArp5
      framed('snare', 'Laser snare', 'snare', 'DDCBA8', [659.7, 311.3, 294, 261.4, 246.9, 219.9], [3, 3, 3, 3, 3, 3]),
      // hatArp5
      framed('hat', 'Blip hat', 'hat', 'F9', [null, null], [0, 0]),
      // hatHiss8
      framed('crash', 'Airlock', 'cymbal', 'DDDCCC', [null, null, null, null, null, null], [0, 0, 0, 0, 0, 0])
    ]
  };
  kits.lofiKit = {
    id: 'lofiKit', name: 'Lo-fi kit', main: ['kick', 'snare', 'hat', 'clap', 'crash'],
    drums: [
      // kickPlain5
      framed('kick', 'Soft kick', 'kick', 'EEDB', [130.9, 69.3, 51.9, 46.2], [null, null, null, null]),
      // snareHiss5
      framed('snare', 'Dusty snare', 'snare', 'CBBAA9', [null, null, null, null, null, null], [19, 19, 19, 19, 19, 19]),
      // Hiss, no tone (style-palettes.md 4): made as a sound for the gaps,
      // the kit's drum by D0k's ruling (8 December 2026). One frame at level
      // 3 was not heard (his marks, the same day): three frames falling 8,
      // 7, 6 [A: "level 6 to 8", his ruling].
      framed('crackle', 'Vinyl crackle', 'hat', '876', [null, null, null], [1, 1, 1])
    ]
  };
  ['hat', 'clap', 'crash', 'openHat', 'ride', 'highTom', 'lowTom', 'rim'].forEach(function (id) {
    kits.lofiKit.drums.push(kits.rockKit.drums.filter(function (d) { return d.id === id; })[0]);
  });

  presets.kits = kits;
  // The kits Change kit offers: the re-voiced ones. The earlier kits play
  // the songs that name them.
  presets.KITS = ['rockKit', 'chipKit', 'synthwaveKit', 'darkwaveKit', 'orchestraKit', 'handKit', 'scifiKit', 'lofiKit'];
  presets.EARLIER_KITS = ['rock', 'chip', 'synthwave', 'darkwave', 'orchestra', 'hand', 'scifi', 'lofi'];
  // The parts' sounds before the user chooses any, and the kit a new song
  // starts on: chip library sounds (src/presets/chip-library.js, as levelled
  // there), each the nearest unused by measure to the earlier default in its
  // role (the Tune's then moved to the near twin the library kept in its
  // place), and the re-voiced Rock kit. Copied here because the library loads
  // on first use; a test holds them equal to the library's.
  presets.partSounds = {
    tune: { id: 'leadPlain3', name: 'Steady lead', form: {"lanes":{"volume":{"steps":[11,11,11,11,11,11,11,11],"loop":0}},"release":2,"labels":{"settings":{"volume":"|BBBBBBBB","fade":2}}} },
    chords: { id: 'padPlain3', name: 'Clipped slow pad', form: {"lanes":{"volume":{"steps":[9,10,11,11,12,12,12,13,13,13,12,12,12,12,12,11,11,11,10,10,9,9,9,9,8,8,8,8,8,8,8,8,9,9,9,9,9,9,9,9,8,8,8,8,8,8,8,8,9,9],"loop":49}},"release":2,"labels":{"settings":{"volume":"9ABBCCCDDDCCCCCBBBAA99998888888899999999888888889|9","fade":2}}} },
    bass: { id: 'bassToneHiss4', name: 'Quick fading bass', form: {"lanes":{"volume":{"steps":[14,14,13,12,12,12,11,10,10,9,9,8,8,7],"loop":13},"switches":{"steps":[{"tone":true,"noise":true},{"tone":true}],"hold":true}},"release":2,"labels":{"settings":{"volume":"EEDCCCBAA9988|7","noise":{"period":0,"frames":[0]},"fade":2}}} },
    drums: { id: 'rockKit', name: kits.rockKit.name, kit: 'rockKit' }
  };
  // The defaults before the re-voice (Flute, Electric piano, Bass guitar
  // (picked) and the earlier Rock kit): kept only for project files saved
  // before every song held its own copies, which named them by leaving them
  // out (core.keepEarlierSounds). Not shown in the library.
  presets.earlierPartSounds = {
    tune: { id: 'flute', name: 'Flute', form: {"lanes":{"volume":{"steps":[6,9,11,12,12],"loop":4},"switches":{"steps":[{"tone":true,"noise":true},{"tone":true}],"hold":true},"noise":{"steps":[1],"hold":true}},"release":2,"vibrato":{"cents":12,"hz":5,"from":14},"labels":{"settings":{"volume":"69BC|C","fade":2,"vibrato":{"cents":12,"hz":5,"from":14},"noise":{"period":1,"frames":[0]}}}} },
    chords: { id: 'electricPiano', name: 'Electric piano', form: {"lanes":{"volume":{"steps":[15,13,12,11,10,9,9,8,8,7,7,6,6],"loop":12}},"release":3,"vibrato":{"cents":6,"hz":4,"from":6},"labels":{"settings":{"volume":"FDCBA9988776|6","fade":3,"vibrato":{"cents":6,"hz":4,"from":6}}}} },
    bass: { id: 'bassPicked', name: 'Bass guitar', form: {"lanes":{"volume":{"steps":[15,14,14,13,13,12,12,11,11],"loop":8},"switches":{"steps":[{"tone":true,"noise":true},{"tone":true}],"hold":true},"noise":{"steps":[6],"hold":true}},"release":2,"labels":{"settings":{"volume":"FEEDDCCB|B","fade":2,"noise":{"period":6,"frames":[0]}}}} },
    drums: { id: 'rock', name: kits.rock.name, kit: 'rock' }
  };
  // Each part sound is stored in the lane form (FMT-032, as the library's,
  // src/presets/sound-library.js); until songs store the lane form, a song
  // copies the settings it was made with (`sound`, its labels).
  [presets.partSounds, presets.earlierPartSounds].forEach(function (set) {
    ['tune', 'chords', 'bass'].forEach(function (part) { set[part].sound = set[part].form.labels.settings; });
  });
})();
