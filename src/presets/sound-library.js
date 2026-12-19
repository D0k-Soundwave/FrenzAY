// SPDX-License-Identifier: CC0-1.0
// The sound library of the Sounds stage (Simple slice 5, board desktop-20):
// the four real-instrument sets of docs/design/presets/real-instruments.md
// (Band, Orchestra, Folk, Keys & mallets), the chip classics of
// chip-classics.md in their six groups, and the synthwave and darkwave
// sounds of synthwave-darkwave.md; the drum kits of part-sounds.js as one
// choice each. The chip library (chip-library.js) comes first; these
// families follow it, marked `earlier`. This sound data is CC0 1.0: it becomes part of users' songs
// (docs/09-licensing.md). Loaded on first use, with the Sounds stage.
//
// Each sound is stored in the one sound form, the lane form (FMT-032;
// docs/02-architecture.md, "The one sound form"), written once from the
// design tables' settings, which it keeps as its labels: volume levels in
// hex with '|' before the loop, fade, vibrato, noise, pitch steps (the last
// one held), slide, glide, chord pattern (arp), gating, a fixed pitch (hz),
// and the buzz with its tone-only Lite version. The Outrun lead is kept as
// its settings (a glide from the note before, which the lane form does not
// hold), and so is a tuned sound's design. Every value is the design's starting
// point, to be tuned by ear (real-instruments.md 7). Where the design gives
// a buzz sound no Lite version, one is made from its tone [A], and listed
// with the slice's report. A sound may give how far above it Thicken
// (SND-019) plays its second layer, in cents (the two pads of
// presets/synthwave-darkwave.md); the part plays thickened only when marked.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var presets = App.presets = App.presets || {};

  // A note name ("G3", "Bb1", "F#3") as a MIDI note (C4 = 60).
  var STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function midi(name) {
    var m = /^([A-G])([b#]?)(-?\d)$/.exec(name);
    return 12 * (Number(m[3]) + 1) + STEPS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }
  var range = function (text) { var p = text.split('-'); return [midi(p[0]), midi(p[1])]; };

  var vib = function (cents, hz, from) { return { cents: cents, hz: hz, from: from || 0 }; };
  var noise = function (period, frames) { return { period: period, frames: frames }; };
  var arp = function (steps, speed, frames) { var a = { steps: steps, speed: speed || 1 }; if (frames) a.frames = frames; return a; };

  // Each sound is stored in the lane form (FMT-032; core.soundForm, docs/
  // 02-architecture.md "The one sound form"): the lanes the chip plays at
  // the 128K's clock, its settings kept as labels. The entry keeps the form
  // (`form`) and, until songs store the lane form, hands a song the
  // settings it was made with (`sound`, its labels), from which the
  // sequencer writes the same lanes. A sound the lane form does not hold
  // yet (a glide from the note before) and a tuned sound's `design` are
  // kept as settings (`form` null).
  var formOf = function (s) { return s && s.lanes ? s : null; };
  var settingsOf = function (s) { return s && s.lanes ? s.labels.settings : s; };
  var sounds = {};
  var families = [];
  // A family: its id, and its sounds as [id, name, range or null, sound],
  // or, for the chip classics, its groups as [groupId, [sounds...]].
  function family(id, list, groups) {
    var f = { id: id, sounds: [] };
    var add = function (row) {
      sounds[row[0]] = { id: row[0], name: row[1], family: id, range: row[2] ? range(row[2]) : null, sound: settingsOf(row[3]), form: formOf(row[3]) };
      // The range is spelt with flats where the design spells it so (B♭3).
      if (row[2] && /[A-G]b/.test(row[2])) sounds[row[0]].flats = true;
      f.sounds.push(row[0]);
      return row[0];
    };
    if (groups) {
      f.groups = groups.map(function (g) { return { id: g[0], sounds: g[1].map(add) }; });
    } else {
      list.forEach(add);
    }
    families.push(f);
  }

  // ---- Chip classics (chip-classics.md 1 to 6)
  family('chip', null, [
    ['buzzBass', [
      ['sawBuzzBass', 'Saw buzz bass', 'C1-C4', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":8,"restart":true},{"shape":8}],"hold":true}},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,13,13,12,12,12],"loop":6}},"release":2},"labels":{"settings":{"volume":"F","buzz":{"shape":8},"lite":{"volume":"FEDDCC|C","fade":2}}}}],
      ['roundBuzzBass', 'Round buzz bass', 'C1-C4', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":10,"restart":true},{"shape":10}],"hold":true}},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[13,13,12,12,11,11,11],"loop":6}},"release":2},"labels":{"settings":{"volume":"F","buzz":{"shape":10,"endLow":true},"lite":{"volume":"DDCCBB|B","fade":2}}}}],
      ['brightBuzzBass', 'Bright buzz bass', 'C1-C4', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":12,"restart":true},{"shape":12}],"hold":true}},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,13,13,12,12,12],"loop":6}},"release":2},"labels":{"settings":{"volume":"F","buzz":{"shape":12},"lite":{"volume":"FEDDCC|C","fade":2}}}}],
      ['softBuzzBass', 'Soft buzz bass', 'C1-C4', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":14,"restart":true},{"shape":14}],"hold":true}},"buzz":{"shape":14,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[13,13,12,12,11,11,11],"loop":6}},"release":2},"labels":{"settings":{"volume":"F","buzz":{"shape":14,"endLow":true},"lite":{"volume":"DDCCBB|B","fade":2}}}}],
      ['buzzPluckBass', 'Buzz pluck bass', 'C1-C4', {"lanes":{"volume":{"steps":[15,15,15,15,15,15,9,8,7,6,5],"loop":10},"switches":{"steps":[{"tone":true,"noise":true},{"tone":true}],"hold":true},"noise":{"steps":[6],"hold":true},"buzz":{"steps":[{"shape":8,"restart":true},{"shape":8},{"shape":8},{"shape":8},{"shape":8},{"shape":8},{}],"hold":true}},"release":2,"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,13,13,12,12,9,8,7,6,5],"loop":10}},"release":2},"labels":{"settings":{"volume":"FFFFFF9876|5","fade":2,"buzz":{"shape":8,"until":6},"noise":{"period":6,"frames":[0]},"lite":{"volume":"FEDDCC9876|5","fade":2}}}}],
      ['syncBass', 'Sync bass', 'C2-C4', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":8,"tone":true,"restart":true},{"shape":8,"tone":true}],"hold":true}},"buzz":{"shape":8,"ratio":2,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,13,13,13],"loop":4}},"release":2},"labels":{"settings":{"volume":"F","buzz":{"shape":8,"tone":true,"ratio":2},"lite":{"volume":"FEDD|D","fade":2}}}}]
    ]],
    ['buzzLead', [
      ['sawLead', 'Saw lead', 'C3-C6', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":8,"tone":true,"restart":true},{"shape":8,"tone":true}],"hold":true}},"vibrato":{"cents":15,"hz":6,"from":10},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,13,13,13],"loop":4}},"release":2,"vibrato":{"cents":15,"hz":6,"from":10}},"labels":{"settings":{"volume":"F","buzz":{"shape":8,"tone":true},"vibrato":{"cents":15,"hz":6,"from":10},"lite":{"volume":"FEDD|D","fade":2,"vibrato":{"cents":15,"hz":6,"from":10}}}}}],
      ['hollowLead', 'Hollow lead', 'C3-C6', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":10,"tone":true,"restart":true},{"shape":10,"tone":true}],"hold":true}},"vibrato":{"cents":12,"hz":5,"from":12},"buzz":{"shape":10,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,13,13,13],"loop":4}},"release":2,"vibrato":{"cents":12,"hz":5,"from":12}},"labels":{"settings":{"volume":"F","buzz":{"shape":10,"tone":true},"vibrato":{"cents":12,"hz":5,"from":12},"lite":{"volume":"FEDD|D","fade":2,"vibrato":{"cents":12,"hz":5,"from":12}}}}}],
      ['syncLead', 'Sync lead', 'C3-C6', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":8,"tone":true,"restart":true},{"shape":8,"tone":true}],"hold":true},"pitch":{"steps":[{"cents":-100},{"cents":-50},{}],"hold":true}},"buzz":{"shape":8,"ratio":2,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,13,13,13],"loop":4},"pitch":{"steps":[{"cents":-100},{"cents":-50},{}],"hold":true}},"release":2},"labels":{"settings":{"volume":"F","buzz":{"shape":8,"tone":true,"ratio":2},"slide":{"cents":-100,"frames":2},"lite":{"volume":"FEDD|D","fade":2,"slide":{"cents":-100,"frames":2}}}}}],
      ['screamer', 'Screamer', 'C4-C6', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":12,"tone":true,"restart":true},{"shape":12,"tone":true}],"hold":true}},"vibrato":{"cents":30,"hz":7,"from":6},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,13,13,13],"loop":4}},"release":2,"vibrato":{"cents":30,"hz":7,"from":6}},"labels":{"settings":{"volume":"F","buzz":{"shape":12,"tone":true},"vibrato":{"cents":30,"hz":7,"from":6},"lite":{"volume":"FEDD|D","fade":2,"vibrato":{"cents":30,"hz":7,"from":6}}}}}]
    ]],
    ['squareLead', [
      ['squareLead', 'Square lead', 'C3-C7', {"lanes":{"volume":{"steps":[15,14,13,13,13],"loop":4}},"release":2,"labels":{"settings":{"volume":"FEDD|D","fade":2}}}],
      ['vibratoLead', 'Vibrato lead', 'C3-C7', {"lanes":{"volume":{"steps":[15,14,13,13,13],"loop":4}},"release":2,"vibrato":{"cents":20,"hz":6,"from":12},"labels":{"settings":{"volume":"FEDD|D","fade":2,"vibrato":{"cents":20,"hz":6,"from":12}}}}],
      ['slideLead', 'Slide lead', 'C3-C6', {"lanes":{"volume":{"steps":[14,14,13,13,13],"loop":4},"pitch":{"steps":[{"cents":-200},{"cents":-133.33333333333334},{"cents":-66.66666666666667},{}],"hold":true}},"release":3,"labels":{"settings":{"volume":"EEDD|D","fade":3,"slide":{"cents":-200,"frames":3}}}}],
      ['softLead', 'Soft lead', 'C4-C7', {"lanes":{"volume":{"steps":[6,9,11,12,13,13],"loop":5}},"release":3,"vibrato":{"cents":10,"hz":5,"from":14},"labels":{"settings":{"volume":"69BCD|D","fade":3,"vibrato":{"cents":10,"hz":5,"from":14}}}}],
      ['thinLead', 'Thin lead', 'C4-C7', {"lanes":{"volume":{"steps":[15,15,14,14,14],"loop":4},"switches":{"steps":[{"tone":true},{"tone":true,"mute":true}],"loop":0}},"release":2,"labels":{"settings":{"volume":"FFEE|E","fade":2,"gate":{"on":1,"off":1}}}}],
      ['bell', 'Bell', 'C4-C7', {"lanes":{"volume":{"steps":[15,13,11,9,8,7,6,5,4],"loop":8},"pitch":{"steps":[{},{"semitones":24},{},{"semitones":24},{}],"hold":true}},"release":4,"labels":{"settings":{"volume":"FDB98765|4","fade":4,"arp":{"steps":[0,24],"speed":1,"frames":4}}}}],
      ['staccatoPluck', 'Staccato pluck', 'C3-C6', { volume: 'FC963', noise: noise(3, [0]) }],
      // Theremin-like (more-styles.md 2.2): in from two semitones under, wide slow vibrato [A].
      ['ghostWail', 'Ghost wail', 'C4-C6', {"lanes":{"volume":{"steps":[3,5,7,9,11,12,12,12],"loop":7},"pitch":{"steps":[{"cents":-200},{"cents":-180},{"cents":-160},{"cents":-140},{"cents":-120},{"cents":-100},{"cents":-80},{"cents":-60},{"cents":-40},{"cents":-20},{}],"hold":true}},"release":8,"vibrato":{"cents":40,"hz":4,"from":10},"labels":{"settings":{"volume":"3579BCC|C","fade":8,"slide":{"cents":-200,"frames":10},"vibrato":{"cents":40,"hz":4,"from":10}}}}]
    ]],
    ['chordPad', [
      ['majorArpeggio', 'Major arpeggio', 'C3-C6', {"lanes":{"volume":{"steps":[14,13,13,12,12],"loop":4},"pitch":{"steps":[{},{"semitones":4},{"semitones":7}],"loop":0}},"release":2,"labels":{"settings":{"volume":"EDDC|C","fade":2,"arp":{"steps":[0,4,7],"speed":1}}}}],
      ['minorArpeggio', 'Minor arpeggio', 'C3-C6', {"lanes":{"volume":{"steps":[14,13,13,12,12],"loop":4},"pitch":{"steps":[{},{"semitones":3},{"semitones":7}],"loop":0}},"release":2,"labels":{"settings":{"volume":"EDDC|C","fade":2,"arp":{"steps":[0,3,7],"speed":1}}}}],
      ['seventhArpeggio', 'Seventh arpeggio', 'C3-C6', {"lanes":{"volume":{"steps":[14,13,13,12,12],"loop":4},"pitch":{"steps":[{},{"semitones":4},{"semitones":7},{"semitones":10}],"loop":0}},"release":2,"labels":{"settings":{"volume":"EDDC|C","fade":2,"arp":{"steps":[0,4,7,10],"speed":1}}}}],
      ['powerArpeggio', 'Power arpeggio', 'C2-C5', {"lanes":{"volume":{"steps":[15,14,14,14,14],"loop":4},"pitch":{"steps":[{},{"semitones":7},{"semitones":12}],"loop":0}},"release":2,"labels":{"settings":{"volume":"FEEE|E","fade":2,"arp":{"steps":[0,7,12],"speed":1}}}}],
      ['slowArpeggioPad', 'Slow arpeggio pad', 'C3-C6', {"lanes":{"volume":{"steps":[5,7,9,11,12,12,12],"loop":6},"pitch":{"steps":[{},{},{"semitones":4},{"semitones":4},{"semitones":7},{"semitones":7},{"semitones":12},{"semitones":12}],"loop":0}},"release":4,"vibrato":{"cents":8,"hz":4,"from":0},"labels":{"settings":{"volume":"579BCC|C","fade":4,"arp":{"steps":[0,4,7,12],"speed":2},"vibrato":{"cents":8,"hz":4,"from":0}}}}],
      ['chordStab', 'Chord stab', 'C3-C6', { volume: 'FEC97', arp: arp([0, 4, 7]), noise: noise(4, [0]) }]
    ]],
    ['gated', [
      ['gatedPad', 'Gated pad', 'C3-C6', {"lanes":{"volume":{"steps":[13,13,13,13,13],"loop":4},"switches":{"steps":[{"tone":true},{"tone":true},{"tone":true},{"tone":true,"mute":true},{"tone":true,"mute":true},{"tone":true,"mute":true}],"loop":0},"pitch":{"steps":[{},{"semitones":7}],"loop":0}},"release":3,"labels":{"settings":{"volume":"DDDD|D","fade":3,"arp":{"steps":[0,7],"speed":1},"gate":{"on":3,"off":3}}}}],
      ['tremoloOrgan', 'Tremolo organ', 'C2-C6', { volume: 'ECEC|EC', arp: arp([0, 12]) }],
      ['stutterLead', 'Stutter lead', 'C3-C6', {"lanes":{"volume":{"steps":[15,15,15,15,15],"loop":4},"switches":{"steps":[{"tone":true},{"tone":true,"mute":true},{"tone":true,"mute":true}],"loop":0}},"labels":{"settings":{"volume":"FFFF|F","gate":{"on":1,"off":2}}}}],
      ['echoPluck', 'Echo pluck', 'C3-C6', {"lanes":{"volume":{"steps":[15,9,6,3,0,0,9,6,3,0],"loop":9}},"labels":{"settings":{"volume":"F96300963|0"}}}]
    ]],
    ['moving', [
      ['buzzRestart', 'Buzz restart', 'C1-C4', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":8,"restart":true},{"shape":8,"restart":true}],"hold":true}},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,13,13,12,12,12],"loop":6}},"release":2},"labels":{"settings":{"volume":"F","buzz":{"shape":8,"restartEvery":true},"lite":{"volume":"FEDDCC|C","fade":2}}}}],
      // The buzz period up 3% over the first half of the note and back.
      ['buzzSweep', 'Buzz sweep', 'C1-C4', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":8,"restart":true},{"shape":8}],"hold":true}},"buzz":{"shape":8,"sweep":0.03,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,13,13,12,12,12],"loop":6}},"release":2},"labels":{"settings":{"volume":"F","buzz":{"shape":8,"sweep":0.03},"lite":{"volume":"FEDDCC|C","fade":2}}}}],
      // The tone one period sharp of the buzz: slow beating.
      ['buzzChorus', 'Buzz chorus', 'C1-C4', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":8,"tone":true,"restart":true},{"shape":8,"tone":true}],"hold":true}},"buzz":{"shape":8,"toneDetune":-1,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,13,13,12,12,12],"loop":6}},"release":2},"labels":{"settings":{"volume":"F","buzz":{"shape":8,"tone":true,"toneDetune":-1},"lite":{"volume":"FEDDCC|C","fade":2}}}}],
      // One slow rise of the buzz, 2 seconds, for intros and risers.
      ['reverseSwell', 'Reverse swell', 'C1-C7', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":13,"restart":true},{"shape":13}],"hold":true}},"buzz":{"shape":13,"fixedPeriod":13855},"lite":{"lanes":{"volume":{"steps":[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,15],"loop":15}}},"labels":{"settings":{"volume":"F","buzz":{"shape":13,"seconds":2},"lite":{"volume":"123456789ABCDEF|F"}}}}]
    ]]
  ]);

  // ---- Band (real-instruments.md 4.1)
  family('band', [
    ['bassFingered', 'Bass guitar (fingered)', 'E1-G3', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{},{"shape":14,"restart":true},{"shape":14}],"hold":true}},"buzz":{"shape":14,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,13,12,11,10,9,9,8],"loop":7}},"release":2},"labels":{"settings":{"volume":"F","buzz":{"shape":14,"endLow":true,"from":1},"lite":{"volume":"FDCBA99|8","fade":2}}}}],
    ['bassPicked', 'Bass guitar (picked)', 'E1-G3', { volume: 'FEEDDCCB|B', fade: 2, noise: noise(6, [0]) }],
    ['slapBass', 'Slap bass', 'E1-G3', { volume: 'FFC97|5', fade: 1, pitch: [12, 0], noise: noise(3, [0]) }],
    ['cleanGuitar', 'Clean guitar', 'E2-E5', {"lanes":{"volume":{"steps":[15,14,13,12,11,11,10,9,9,8,8,7,7,6,6,5,5],"loop":16},"switches":{"steps":[{"tone":true,"noise":true},{"tone":true}],"hold":true},"noise":{"steps":[4],"hold":true}},"release":3,"labels":{"settings":{"volume":"FEDCBBA998877665|5","fade":3,"noise":{"period":4,"frames":[0]}}}}],
    ['mutedGuitar', 'Muted guitar', 'E2-E4', { volume: 'FC852', noise: noise(4, [0]) }],
    ['overdrivenGuitar', 'Overdriven guitar', 'E2-C5', { volume: 'F', buzz: { shape: 8, tone: true, detune: 1 }, vibrato: vib(15, 5.5, 15), lite: { volume: 'FFEEDD|D', vibrato: vib(15, 5.5, 15) } }],
    ['powerChord', 'Power chord', 'E2-A3', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":8,"tone":true,"restart":true},{"shape":8,"tone":true}],"hold":true},"pitch":{"steps":[{},{"semitones":7}],"loop":0}},"buzz":{"shape":8,"detune":1,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,15,14,14,13,13,13],"loop":6},"pitch":{"steps":[{},{"semitones":7}],"loop":0}}},"labels":{"settings":{"volume":"F","buzz":{"shape":8,"tone":true,"detune":1},"arp":{"steps":[0,7],"speed":1},"lite":{"volume":"FFEEDD|D","arp":{"steps":[0,7],"speed":1}}}}}],
    ['leadGuitar', 'Lead guitar', 'A3-E6', {"lanes":{"volume":{"steps":[13,15,15,14,14,14],"loop":5},"pitch":{"steps":[{"cents":-100},{"cents":-66.66666666666667},{"cents":-33.333333333333336},{}],"hold":true}},"release":4,"vibrato":{"cents":25,"hz":6,"from":12},"labels":{"settings":{"volume":"DFFEE|E","fade":4,"slide":{"cents":-100,"frames":3},"vibrato":{"cents":25,"hz":6,"from":12}}}}],
    ['electricPiano', 'Electric piano', 'C2-C6', {"lanes":{"volume":{"steps":[15,13,12,11,10,9,9,8,8,7,7,6,6],"loop":12}},"release":3,"vibrato":{"cents":6,"hz":4,"from":6},"labels":{"settings":{"volume":"FDCBA9988776|6","fade":3,"vibrato":{"cents":6,"hz":4,"from":6}}}}],
    ['rockOrgan', 'Rock organ', 'C2-C6', { volume: 'FDD|D', arp: arp([0, 12]), vibrato: vib(10, 6.5, 0), noise: noise(2, [0]) }],
    ['saxophone', 'Saxophone', 'A2-E5', { volume: 'F', buzz: { shape: 12, tone: true }, slide: { cents: -40, frames: 2 }, vibrato: vib(20, 5, 14), noise: noise(8, [0, 1]),
      lite: { volume: '8BDEE|E', slide: { cents: -40, frames: 2 }, vibrato: vib(20, 5, 14) } }],
    // Saw buzz on the note for three frames, then gone in two (style-palettes.md 4).
    ['palmChug', 'Palm-muted chug', 'E1-E3', {"lanes":{"volume":{"steps":[15,15,15,9,4,0],"loop":5},"buzz":{"steps":[{"shape":8,"restart":true},{"shape":8},{"shape":8},{}],"hold":true}},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,12,8,4,0],"loop":4}}},"labels":{"settings":{"volume":"FFF94|0","buzz":{"shape":8,"until":3},"lite":{"volume":"FC84|0"}}}}]
  ]);

  // ---- Orchestra (real-instruments.md 4.2)
  family('orchestra', [
    ['violin', 'Violin', 'G3-E7', { volume: '579B', fade: 1, buzz: { shape: 12, tone: true, from: 4 }, vibrato: vib(20, 6, 12), noise: noise(2, [0]), lite: { volume: '579BCD|D', fade: 2, vibrato: vib(20, 6, 12) } }],
    // Its release cut, as every buzz sound's (D0k's ruling, 8 December 2026).
    ['viola', 'Viola', 'C3-E6', {"lanes":{"volume":{"steps":[5,7,9,11],"hold":true},"switches":{"steps":[{"tone":true,"noise":true},{"tone":true}],"hold":true},"noise":{"steps":[2],"hold":true},"buzz":{"steps":[{},{},{},{},{"shape":12,"tone":true,"restart":true},{"shape":12,"tone":true}],"hold":true}},"vibrato":{"cents":18,"hz":5.5,"from":12},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[5,7,9,11,12,13,13],"loop":6}},"release":2,"vibrato":{"cents":18,"hz":5.5,"from":12}},"labels":{"settings":{"volume":"579B","buzz":{"shape":12,"tone":true,"from":4},"vibrato":{"cents":18,"hz":5.5,"from":12},"noise":{"period":2,"frames":[0]},"lite":{"volume":"579BCD|D","fade":2,"vibrato":{"cents":18,"hz":5.5,"from":12}}}}}],
    ['cello', 'Cello', 'C2-A4', { volume: '68A', buzz: { shape: 12, from: 3 }, vibrato: vib(15, 5, 14), lite: { volume: '68ACD|D', fade: 3, vibrato: vib(15, 5, 14) } }],
    ['doubleBass', 'Double bass (bowed)', 'E1-G3', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":14,"restart":true},{"shape":14}],"hold":true}},"buzz":{"shape":14,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[6,9,11,12,12],"loop":4}},"release":3},"labels":{"settings":{"volume":"F","buzz":{"shape":14,"endLow":true},"lite":{"volume":"69BC|C","fade":3}}}}],
    ['pizzicatoStrings', 'Pizzicato strings', 'C2-C6', { volume: 'FC9642', noise: noise(3, [0]) }],
    ['stringSection', 'String section', 'C2-C6', {"lanes":{"volume":{"steps":[3,5,7,9,11,12,13,13],"loop":7}},"release":4,"vibrato":{"cents":12,"hz":5.5,"from":10},"labels":{"settings":{"volume":"3579BCD|D","fade":4,"vibrato":{"cents":12,"hz":5.5,"from":10}}}}],
    ['flute', 'Flute', 'C4-C7', { volume: '69BC|C', fade: 2, vibrato: vib(12, 5, 14), noise: noise(1, [0]) }],
    ['piccolo', 'Piccolo', 'C5-C7', {"lanes":{"volume":{"steps":[8,11,13,13],"loop":3},"switches":{"steps":[{"tone":true,"noise":true},{"tone":true}],"hold":true},"noise":{"steps":[1],"hold":true}},"release":1,"vibrato":{"cents":8,"hz":5,"from":14},"labels":{"settings":{"volume":"8BD|D","fade":1,"vibrato":{"cents":8,"hz":5,"from":14},"noise":{"period":1,"frames":[0]}}}}],
    ['clarinet', 'Clarinet', 'E3-C6', {"lanes":{"volume":{"steps":[8,11,13,13],"loop":3}},"release":2,"labels":{"settings":{"volume":"8BD|D","fade":2}}}],
    ['oboe', 'Oboe', 'Bb3-G6', { volume: 'F', buzz: { shape: 8, tone: true }, vibrato: vib(10, 5.5, 10), lite: { volume: 'ADD|D', arp: arp([0, 12]) } }],
    ['bassoon', 'Bassoon', 'Bb1-E4', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":8,"tone":true,"restart":true},{"shape":8,"tone":true}],"hold":true}},"buzz":{"shape":8,"ratio":2,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[9,12,13,13],"loop":3}}},"labels":{"settings":{"volume":"F","buzz":{"shape":8,"tone":true,"ratio":2},"lite":{"volume":"9CD|D"}}}}],
    ['trumpet', 'Trumpet', 'F#3-C6', { volume: 'F', buzz: { shape: 8, tone: true, from: 1 }, slide: { cents: -30, frames: 2 }, vibrato: vib(15, 5.5, 16), lite: { volume: 'DFFE|E', slide: { cents: -30, frames: 2 }, vibrato: vib(15, 5.5, 16) } }],
    ['trombone', 'Trombone', 'E2-Bb4', { volume: 'F', buzz: { shape: 8 }, slide: { cents: -100, frames: 4 }, lite: { volume: 'BDEE|E', slide: { cents: -100, frames: 4 } } }],
    ['frenchHorn', 'French horn', 'B1-F5', {"lanes":{"volume":{"steps":[7,9],"hold":true},"buzz":{"steps":[{},{},{"shape":10,"restart":true},{"shape":10}],"hold":true}},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[5,7,9,10,11,11],"loop":5}},"release":4},"labels":{"settings":{"volume":"79","buzz":{"shape":10,"endLow":true,"from":2},"lite":{"volume":"579AB|B","fade":4}}}}],
    ['tuba', 'Tuba', 'D1-F3', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":14,"restart":true},{"shape":14}],"hold":true}},"buzz":{"shape":14,"ratio":2,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[10,12,12,12],"loop":3}}},"labels":{"settings":{"volume":"F","buzz":{"shape":14,"endLow":true,"ratio":2},"lite":{"volume":"ACC|C"}}}}],
    ['harp', 'Harp', 'C2-G6', {"lanes":{"volume":{"steps":[15,13,11,10,9,8,7,6,5,4,3,3,2,2,1],"hold":true}},"release":2,"labels":{"settings":{"volume":"FDBA98765433221","fade":2}}}],
    ['glockenspiel', 'Glockenspiel', 'G5-C7', {"lanes":{"volume":{"steps":[15,11,9,7,6,5,4,3,2,2,1],"hold":true},"pitch":{"steps":[{"semitones":12},{}],"hold":true}},"release":1,"labels":{"settings":{"volume":"FB976543221","fade":1,"pitch":[12,0]}}}],
    // The clash between tone and buzz (2.76 times the tone's period) makes the clang.
    // Remade by D0k's marks (8 December 2026; the buzz design was bad in both
    // versions): a tone-only bell, a bright attack, a slow fall, an octave
    // flicker on its first frame, at the leads' level by the no-distortion
    // rules [M: scripts/measure-library-sounds.js, -29.3 dB at C5].
    ['tubularBell', 'Tubular bell', 'C4-G5', {"lanes":{"volume":{"steps":[15,13,12,11,11,10,10,9,9,9,8,8,8,7,7,7,6,6,6,5,5,5,4,4,4,3,3,3,2,2,2,1,1,1],"hold":true},"pitch":{"steps":[{"semitones":12},{}],"hold":true}},"release":2,"labels":{"settings":{"volume":"FDCBBAA999888777666555444333222111","fade":2,"pitch":[12,0]}}}],
    ['choir', 'Choir "aah"', 'C3-C6', {"lanes":{"volume":{"steps":[2,4,6,8,10,11,12,12],"loop":7},"switches":{"steps":[{"tone":true,"noise":true},{"tone":true,"noise":true},{"tone":true,"noise":true},{"tone":true}],"hold":true},"noise":{"steps":[1],"hold":true}},"release":5,"vibrato":{"cents":18,"hz":5,"from":8},"labels":{"settings":{"volume":"2468ABC|C","fade":5,"vibrato":{"cents":18,"hz":5,"from":8},"noise":{"period":1,"frames":[0,1,2]}}}}],
    // The Timpani drum as a sound, played at the key's notes: two semitones high, settling over three frames; tone only.
    ['tunedTimpani', 'Tuned timpani', 'C2-C4', {"lanes":{"volume":{"steps":[14,14,13,12,11,10,9,8,7,6,5,4,3,2,1,1,0],"loop":16},"pitch":{"steps":[{"cents":200},{"cents":133.33333333333334},{"cents":66.66666666666667},{}],"hold":true}},"labels":{"settings":{"volume":"EEDCBA9876543211|0","slide":{"cents":200,"frames":3}}}}],
    // The note and a whole tone above it, two frames each; tone only (style-palettes.md 4).
    ['trillTone', 'Trill', 'C4-C7', {"lanes":{"volume":{"steps":[11,11,11,11,11],"loop":4},"pitch":{"steps":[{},{},{"semitones":2},{"semitones":2}],"loop":0}},"release":2,"labels":{"settings":{"volume":"BBBB|B","fade":2,"arp":{"steps":[0,2],"speed":2}}}}]
  ]);

  // ---- Folk (real-instruments.md 4.3)
  family('folk', [
    ['nylonGuitar', 'Nylon guitar', 'E2-B5', {"lanes":{"volume":{"steps":[15,13,11,10,9,8,7,7,6,6,5,5,4,4,3],"hold":true}},"release":2,"labels":{"settings":{"volume":"FDBA98776655443","fade":2}}}],
    ['steelGuitar', 'Steel-string guitar', 'E2-E6', { volume: 'FEDCBA99887766554', fade: 3, pitch: [12, 0], noise: noise(4, [0]) }],
    ['banjo', 'Banjo', 'C3-C6', {"lanes":{"volume":{"steps":[15,15,11,8,6,4,2],"hold":true},"switches":{"steps":[{"tone":true,"noise":true},{"tone":true}],"hold":true},"noise":{"steps":[3],"hold":true},"pitch":{"steps":[{"semitones":12},{"semitones":12},{}],"hold":true}},"labels":{"settings":{"volume":"FFB8642","pitch":[12,12,0],"noise":{"period":3,"frames":[0]}}}}],
    ['mandolin', 'Mandolin', 'G3-E6', {"lanes":{"volume":{"steps":[15,11,8],"loop":0}},"release":1,"labels":{"settings":{"volume":"|FB8","fade":1}}}],
    ['fiddle', 'Fiddle', 'G3-E7', { volume: '9C', fade: 1, buzz: { shape: 12, tone: true, from: 2 }, slide: { cents: -50, frames: 2 }, vibrato: vib(15, 6, 10), noise: noise(2, [0]),
      lite: { volume: '9CDD|D', slide: { cents: -50, frames: 2 }, vibrato: vib(15, 6, 10) } }],
    ['tinWhistle', 'Tin whistle', 'D5-D7', { volume: 'ACD|D', fade: 1, vibrato: vib(8, 6, 10), noise: noise(1, [0]) }],
    ['recorder', 'Recorder', 'C4-D6', {"lanes":{"volume":{"steps":[8,11,12,12],"loop":3},"switches":{"steps":[{"tone":true,"noise":true},{"tone":true}],"hold":true},"noise":{"steps":[1],"hold":true}},"release":2,"labels":{"settings":{"volume":"8BC|C","fade":2,"noise":{"period":1,"frames":[0]}}}}],
    ['accordion', 'Accordion', 'F2-A5', { volume: 'F', buzz: { shape: 12, tone: true }, vibrato: vib(6, 6, 0), lite: { volume: 'BDD|D', arp: arp([0, 12]) } }],
    ['harmonica', 'Harmonica', 'C4-C7', { volume: 'F', buzz: { shape: 10, tone: true }, slide: { cents: -60, frames: 4 }, vibrato: vib(20, 5, 12),
      lite: { volume: '9CD|D', slide: { cents: -60, frames: 4 }, vibrato: vib(20, 5, 12) } }],
    // The design gives the Bagpipe no Lite version: a steady tone [A].
    ['bagpipe', 'Bagpipe', 'G4-A5', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":8,"tone":true,"restart":true},{"shape":8,"tone":true}],"hold":true}},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[13,13,13,13],"loop":3}}},"labels":{"settings":{"volume":"F","buzz":{"shape":8,"tone":true},"lite":{"volume":"DDD|D"}}}}],
    ['uprightBass', 'Upright bass', 'E1-G3', { volume: 'FDBA9876|5', fade: 2, pitch: [12, 0], noise: noise(5, [0]) }],
    ['dulcimer', 'Hammered dulcimer', 'D3-D6', {"lanes":{"volume":{"steps":[15,12,10,9,7],"loop":3},"pitch":{"steps":[{"semitones":12},{}],"hold":true}},"release":2,"labels":{"settings":{"volume":"FCA|97","fade":2,"pitch":[12,0]}}}],
    ['sitar', 'Sitar', 'C3-C6', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":8,"tone":true,"restart":true},{"shape":8,"tone":true}],"hold":true},"pitch":{"steps":[{"cents":40},{"cents":26.666666666666668},{"cents":13.333333333333334},{}],"hold":true}},"buzz":{"shape":8,"detune":2,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,12,11,10],"loop":4},"pitch":{"steps":[{"cents":40},{"cents":26.666666666666668},{"cents":13.333333333333334},{}],"hold":true}}},"labels":{"settings":{"volume":"F","buzz":{"shape":8,"tone":true,"detune":2},"slide":{"cents":40,"frames":3},"lite":{"volume":"FECB|A","slide":{"cents":40,"frames":3}}}}}],
    // A grace note a whole tone above on the first frame, then the note (style-palettes.md 4).
    ['cutGrace', 'Grace note', 'C4-C7', {"lanes":{"volume":{"steps":[11,11,11,11,11],"loop":4},"pitch":{"steps":[{"semitones":2},{}],"hold":true}},"release":2,"labels":{"settings":{"volume":"BBBB|B","fade":2,"pitch":[2,0]}}}]
  ]);

  // ---- Keys & mallets (real-instruments.md 4.4)
  family('keys', [
    ['piano', 'Piano', 'A1-C7', { volume: 'FEDCBA998877766655544433', fade: 2, noise: noise(3, [0]) }],
    // The single-channel version: vibrato 10 cents at 8 Hz from frame 0.
    ['honkyTonk', 'Honky-tonk piano', 'A1-C7', {"lanes":{"volume":{"steps":[15,14,13,12,11,10,9,9,8,8,7,7,7,6,6,6,5,5,5,4,4,4,3,3],"hold":true},"switches":{"steps":[{"tone":true,"noise":true},{"tone":true}],"hold":true},"noise":{"steps":[3],"hold":true}},"release":2,"vibrato":{"cents":10,"hz":8,"from":0},"labels":{"settings":{"volume":"FEDCBA998877766655544433","fade":2,"noise":{"period":3,"frames":[0]},"vibrato":{"cents":10,"hz":8,"from":0}}}}],
    ['harpsichord', 'Harpsichord', 'C2-C6', { volume: 'FDB98765432', pitch: [12, 0], noise: noise(2, [0]) }],
    ['churchOrgan', 'Church organ', 'C2-C6', {"lanes":{"volume":{"steps":[11,13,13,13],"loop":3},"pitch":{"steps":[{},{"semitones":12},{"semitones":24}],"loop":0}},"release":4,"labels":{"settings":{"volume":"BDD|D","fade":4,"arp":{"steps":[0,12,24],"speed":1}}}}],
    ['softOrgan', 'Soft organ', 'C3-C6', {"lanes":{"volume":{"steps":[10,12,12,12],"loop":3}},"release":2,"vibrato":{"cents":5,"hz":6,"from":0},"labels":{"settings":{"volume":"ACC|C","fade":2,"vibrato":{"cents":5,"hz":6,"from":0}}}}],
    ['celesta', 'Celesta', 'C4-C7', {"lanes":{"volume":{"steps":[15,12,9,7,6,5,4,3,2],"hold":true},"pitch":{"steps":[{"semitones":12},{}],"hold":true}},"release":1,"labels":{"settings":{"volume":"FC9765432","fade":1,"pitch":[12,0]}}}],
    ['musicBox', 'Music box', 'C5-C7', {"lanes":{"volume":{"steps":[15,11,8,6,5,4,3,2,1],"hold":true},"pitch":{"steps":[{"semitones":24},{}],"hold":true}},"release":1,"labels":{"settings":{"volume":"FB8654321","fade":1,"pitch":[24,0]}}}],
    ['marimba', 'Marimba', 'C3-C6', {"lanes":{"volume":{"steps":[15,13,9,6,3,1],"hold":true},"switches":{"steps":[{"tone":true,"noise":true},{"tone":true}],"hold":true},"noise":{"steps":[6],"hold":true}},"labels":{"settings":{"volume":"FD9631","noise":{"period":6,"frames":[0]}}}}],
    ['xylophone', 'Xylophone', 'F4-C7', {"lanes":{"volume":{"steps":[15,12,7,4,1],"hold":true},"switches":{"steps":[{"tone":true,"noise":true},{"tone":true}],"hold":true},"noise":{"steps":[3],"hold":true},"pitch":{"steps":[{"semitones":12},{}],"hold":true}},"labels":{"settings":{"volume":"FC741","pitch":[12,0],"noise":{"period":3,"frames":[0]}}}}],
    ['vibraphone', 'Vibraphone', 'F3-F6', {"lanes":{"volume":{"steps":[15,14,13,12,12,11,10,11],"loop":4}},"release":4,"labels":{"settings":{"volume":"FEDC|CBAB","fade":4}}}],
    ['steelDrum', 'Steel drum', 'C4-C6', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":10,"tone":true,"restart":true},{"shape":10,"tone":true}],"hold":true}},"buzz":{"shape":10,"ratio":1.5,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,13,11,10,9,8],"loop":4},"pitch":{"steps":[{"semitones":12},{}],"hold":true}}},"labels":{"settings":{"volume":"F","buzz":{"shape":10,"tone":true,"ratio":1.5},"lite":{"volume":"FDBA|98","pitch":[12,0]}}}}],
    ['kalimba', 'Kalimba', 'C4-C6', {"lanes":{"volume":{"steps":[15,11,8,6,4,3,2,1],"hold":true},"switches":{"steps":[{"tone":true,"noise":true},{"tone":true}],"hold":true},"noise":{"steps":[8],"hold":true},"pitch":{"steps":[{"semitones":12},{}],"hold":true}},"release":1,"labels":{"settings":{"volume":"FB864321","fade":1,"pitch":[12,0],"noise":{"period":8,"frames":[0]}}}}],
    ['toyPiano', 'Toy piano', 'C5-C7', {"lanes":{"volume":{"steps":[15,10,7,5,3,1],"hold":true},"pitch":{"steps":[{"semitones":12},{"semitones":12},{}],"hold":true}},"labels":{"settings":{"volume":"FA7531","pitch":[12,12,0]}}}],
    // Electric piano with a warble (more-styles.md 2.2): the octave blip on the first four frames, worn-tape wobble [A].
    ['lofiKeys', 'Lo-fi keys', 'C3-C6', {"lanes":{"volume":{"steps":[14,11,9,8,8,7,7,6],"loop":7},"pitch":{"steps":[{},{},{"semitones":12},{"semitones":12},{}],"hold":true}},"release":6,"vibrato":{"cents":8,"hz":0.7,"from":0},"labels":{"settings":{"volume":"EB98877|6","fade":6,"arp":{"steps":[0,12],"speed":2,"frames":4},"vibrato":{"cents":8,"hz":0.7,"from":0}}}}],
    // Bright, short, with an octave blip on its first frame (style-palettes.md 4).
    ['clavinet', 'Clavinet', 'C3-C6', {"lanes":{"volume":{"steps":[15,13,10,7,4,0],"loop":5},"pitch":{"steps":[{"semitones":12},{}],"hold":true}},"labels":{"settings":{"volume":"FDA74|0","pitch":[12,0]}}}],
    // The organ's short offbeat chop (style-palettes.md 4).
    ['organBubble', 'Organ bubble', 'C3-C6', {"lanes":{"volume":{"steps":[15,12,9,6,0],"loop":4}},"labels":{"settings":{"volume":"FC96|0"}}}]
    // The Vinyl crackle made for the gaps (style-palettes.md 4) is the Lo-fi
    // kit's drum (D0k, 8 December 2026): presets/part-sounds.js.
  ]);

  // ---- Synthwave and darkwave (synthwave-darkwave.md 2 and 3)
  family('synth', [
    ['neonPad', 'Neon pad', 'C3-C6', { volume: '3579BB|B', fade: 6, arp: arp([0, 7, 12], 2), vibrato: vib(8, 4, 0), thicken: { cents: 6 } }],
    ['chorusPad', 'Chorus pad', 'C3-C6', {"lanes":{"volume":{"steps":[5,7,9,10,10,10],"loop":5},"pitch":{"steps":[{},{},{"semitones":4},{"semitones":4},{"semitones":7},{"semitones":7}],"loop":0}},"release":6,"vibrato":{"cents":12,"hz":5,"from":0},"labels":{"settings":{"volume":"579AA|A","fade":6,"arp":{"steps":[0,4,7],"speed":2},"vibrato":{"cents":12,"hz":5,"from":0},"thicken":{"cents":10}}}}],
    ['pulseBass', 'Pulse bass', 'C1-C3', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":8,"restart":true},{"shape":8}],"hold":true}},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,12,9,8],"loop":4}},"release":1},"labels":{"settings":{"volume":"F","buzz":{"shape":8},"lite":{"volume":"FEC9|8","fade":1}}}}],
    // Note, octave, note, octave in eighths at 125 bpm (12 frames each).
    ['octaveBass', 'Octave bass', 'C1-C3', { volume: 'F', buzz: { shape: 8 }, arp: arp([0, 12], 12), lite: { volume: 'FEC9|8', fade: 1, arp: arp([0, 12], 12) } }],
    ['outrunLead', 'Outrun lead', 'C3-C6', { volume: 'F', buzz: { shape: 8, tone: true, ratio: 2 }, glide: 4, vibrato: vib(20, 6, 20), lite: { volume: 'FEDD|D', fade: 2, glide: 4, vibrato: vib(20, 6, 20) } }],
    ['arpPluck', 'Arp pluck', 'C3-C6', { volume: 'FC97|5', fade: 1, noise: noise(3, [0]) }],
    ['sunsetBell', 'Sunset bell', 'C4-C7', {"lanes":{"volume":{"steps":[15,13,11,9,8,7,6,5],"loop":7},"pitch":{"steps":[{},{"semitones":12},{},{}],"hold":true}},"release":4,"labels":{"settings":{"volume":"FDB9876|5","fade":4,"arp":{"steps":[0,12],"speed":1,"frames":3}}}}],
    ['coldPad', 'Cold pad', 'C2-C5', { volume: '2468AA|A', fade: 8, arp: arp([0, 3, 7], 3), vibrato: vib(6, 3, 0) }],
    ['postPunkBass', 'Post-punk bass', 'E1-A3', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":10,"tone":true,"restart":true},{"shape":10,"tone":true}],"hold":true}},"buzz":{"shape":10,"ratio":2,"detune":1,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,13,13,13],"loop":4}},"release":2},"labels":{"settings":{"volume":"F","buzz":{"shape":10,"tone":true,"ratio":2,"detune":1},"lite":{"volume":"FEDD|D","fade":2}}}}],
    ['cathedralOrgan', 'Cathedral organ', 'C2-C5', {"lanes":{"volume":{"steps":[12,14,14,14,14],"loop":4},"pitch":{"steps":[{},{"semitones":12},{"semitones":19}],"loop":0}},"release":4,"labels":{"settings":{"volume":"CEEE|E","fade":4,"arp":{"steps":[0,12,19],"speed":1}}}}],
    ['darkLead', 'Dark lead', 'C3-C5', { volume: 'F', buzz: { shape: 10, tone: true }, slide: { cents: -100, frames: 4 }, vibrato: vib(15, 4.5, 16),
      lite: { volume: 'FEDD|D', fade: 2, slide: { cents: -100, frames: 4 }, vibrato: vib(15, 4.5, 16) } }],
    // The buzz period drifts by one either way every 25 frames.
    ['drone', 'Drone', 'C1-C3', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":10,"restart":true,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":-1},{"shape":10,"add":1}],"loop":1}},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[12,12,12,12,12],"loop":4}}},"labels":{"settings":{"volume":"F","buzz":{"shape":10,"endLow":true,"drift":{"by":1,"every":25}},"lite":{"volume":"CCCC|C"}}}}],
    // A tone fixed near 3 kHz with hiss on every frame: clanging, industrial.
    ['metallicHit', 'Metallic hit', null, {"lanes":{"volume":{"steps":[15,12,9,6,4],"hold":true},"switches":{"steps":[{"tone":true,"noise":true}],"hold":true},"noise":{"steps":[2],"hold":true},"pitch":{"steps":[{"fixedPeriod":37}],"hold":true}},"labels":{"settings":{"volume":"FC964","hz":3000,"noise":{"period":2,"all":true}}}}],
    // Bright, beating "wide" lead (more-styles.md 2.2): the tone one period sharp of the buzz.
    ['tranceLead', 'Trance lead', 'C3-C6', { volume: 'F', buzz: { shape: 8, tone: true, toneDetune: 1 }, vibrato: vib(15, 5, 24),
      lite: { volume: 'FEE|E', arp: arp([0, 12], 1, 4) } }]
  ]);

  // ---- Sci-fi (more-styles.md 2.1): the new family of the Sci-fi starter.
  family('scifi', [
    // A low, slowly moving bed: the buzz period drifts by two every 30 frames.
    ['spaceDrone', 'Space drone', 'C1-C3', {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":10,"restart":true,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":-2},{"shape":10,"add":2}],"loop":1}},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[8,8],"loop":1}},"vibrato":{"cents":10,"hz":0.5,"from":0}},"labels":{"settings":{"volume":"F","buzz":{"shape":10,"endLow":true,"drift":{"by":2,"every":30}},"lite":{"volume":"8|8","vibrato":{"cents":10,"hz":0.5,"from":0}}}}}],
    ['starPad', 'Star pad', 'C3-C6', {"lanes":{"volume":{"steps":[1,3,5,7,9,11,13,13],"loop":7},"pitch":{"steps":[{},{},{},{"semitones":7},{"semitones":7},{"semitones":7},{"semitones":14},{"semitones":14},{"semitones":14}],"loop":0}},"release":10,"vibrato":{"cents":6,"hz":2,"from":0},"labels":{"settings":{"volume":"13579BD|D","fade":10,"arp":{"steps":[0,7,14],"speed":3},"vibrato":{"cents":6,"hz":2,"from":0}}}}],
    // Glides up an octave over the note's first 25 frames: slid in from an octave below.
    ['sweep', 'Sweep', 'C2-C5', { volume: '9ABBBBBA|A', fade: 6, slide: { cents: -1200, frames: 25 } }],
    // The note and a tritone above it, every 8 frames.
    ['alarm', 'Alarm', 'C4-C6', { volume: 'DDDD|D', arp: arp([0, 6], 8) }],
    ['beacon', 'Beacon lead', 'C4-C6', {"lanes":{"volume":{"steps":[15,13,11,10],"loop":3},"pitch":{"steps":[{"cents":-100},{"cents":-66.66666666666667},{"cents":-33.333333333333336},{}],"hold":true}},"release":3,"vibrato":{"cents":25,"hz":6,"from":12},"labels":{"settings":{"volume":"FDB|A","fade":3,"slide":{"cents":-100,"frames":3},"vibrato":{"cents":25,"hz":6,"from":12}}}}],
    // Tone ANDed with fine hiss, gated: a radio blip.
    ['transmission', 'Transmission', 'C4-C7', { volume: 'C8C8C8|8', noise: { period: 1, all: true } }]
  ]);

  // ---- The style designs tuned by measure (docs/research/style-palettes.md
  // 1 and 6): each design the style palettes name, held to the no-distortion
  // rules (8 December 2026) as the planner and the engine play it on the
  // 128K (scripts/measure-library-sounds.js; tests/unit/presets/
  // style-designs.test.js): a melodic sound tone only (its hiss out); a
  // buzz only where it is within the buzz tuning limit of the pitch it plays
  // on every frame of a note held 1 s, its Lite version playing above that
  // note (`ranges`), or alone where the buzz is in tune nowhere in its
  // range; no level jump of more than 6 steps from one frame to the next,
  // held or as the note ends (a release faded a step a frame where it was
  // cut), but a buzz sound's release is cut, as its design's is: a buzz
  // cannot fade, and a faded release played the fade on the tone alone
  // after the buzz, a change of timbre in the tail (D0k's ruling, 8 December
  // 2026); and each line at its family's level as the chip library's sounds
  // are, by whole level steps, but never taken down: loud is good (D0k's
  // ruling, 8 December 2026), so every level the family levelling took down is
  // back at its design's, and the String section, the Cathedral organ, the Star
  // pad and the Church organ, which it only made quieter, play their design.
  // The design it was tuned from is kept as the
  // entry's `design`. Only the tuned designs D0k kept by ear are here (his
  // marks, 8 December 2026); the rest play their design. Each row: what changed, and
  // its loudness before and after [M: 8 December 2026, the levels put back 9
  // December 2026; the loudest 0.4 s of
  // a note held 1 s at its part's note, in dBFS; a buzz's level is its own].
  var TUNED = {
    // hiss out: -34.7 to -31.2 dB
    staccatoPluck: {"lanes":{"volume":{"steps":[15,12,9,6,3],"hold":true}},"labels":{"settings":{"volume":"FC963"}}},
    // hiss out, level back to the design's: -26.9 to -26.9 dB (-29.3 at the family's level)
    flute: {"lanes":{"volume":{"steps":[6,9,11,12,12],"loop":4}},"release":2,"vibrato":{"cents":12,"hz":5,"from":14},"labels":{"settings":{"volume":"69BC|C","fade":2,"vibrato":{"cents":12,"hz":5,"from":14}}}},
    // the buzz cut at the end, buzz to 61, Lite above, Lite level and main line back to the design's: -24.7 to -24.7 dB (-29.3 at the family's level)
    oboe: {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":8,"tone":true,"restart":true},{"shape":8,"tone":true}],"hold":true}},"vibrato":{"cents":10,"hz":5.5,"from":10},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[10,13,13,13],"loop":3},"pitch":{"steps":[{},{"semitones":12}],"loop":0}},"release":1},"ranges":[{"from":62,"sound":{"lanes":{"volume":{"steps":[10,13,13,13],"loop":3},"pitch":{"steps":[{},{"semitones":12}],"loop":0}},"release":1}}],"labels":{"settings":{"volume":"F","buzz":{"shape":8,"tone":true},"vibrato":{"cents":10,"hz":5.5,"from":10},"lite":{"volume":"ADD|D","arp":{"steps":[0,12],"speed":1},"fade":1},"ranges":[{"from":62,"sound":{"volume":"ADD|D","arp":{"steps":[0,12],"speed":1},"fade":1}}]}}},
    // hiss out, buzz to 61, Lite above, Lite level back to the design's: -24.7 to -24.7 dB (-29.3 at the family's level)
    violin: {"lanes":{"volume":{"steps":[5,7,9,11],"hold":true},"buzz":{"steps":[{},{},{},{},{"shape":12,"tone":true,"restart":true},{"shape":12,"tone":true}],"hold":true}},"vibrato":{"cents":20,"hz":6,"from":12},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[5,7,9,11,12,13,13],"loop":6}},"release":2,"vibrato":{"cents":20,"hz":6,"from":12}},"ranges":[{"from":62,"sound":{"lanes":{"volume":{"steps":[5,7,9,11,12,13,13],"loop":6}},"release":2,"vibrato":{"cents":20,"hz":6,"from":12}}}],"labels":{"settings":{"volume":"579B","buzz":{"shape":12,"tone":true,"from":4},"vibrato":{"cents":20,"hz":6,"from":12},"lite":{"volume":"579BCD|D","fade":2,"vibrato":{"cents":20,"hz":6,"from":12}},"ranges":[{"from":62,"sound":{"volume":"579BCD|D","fade":2,"vibrato":{"cents":20,"hz":6,"from":12}}}]}}},
    // hiss out, the buzz cut at the end, buzz to 61, Lite above, Lite level back to the design's: -24.7 to -24.7 dB (-29.3 at the family's level)
    fiddle: {"lanes":{"volume":{"steps":[9,12],"hold":true},"buzz":{"steps":[{},{},{"shape":12,"tone":true,"restart":true},{"shape":12,"tone":true}],"hold":true},"pitch":{"steps":[{"cents":-50},{"cents":-25},{}],"hold":true}},"vibrato":{"cents":15,"hz":6,"from":10},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[9,12,13,13,13],"loop":4},"pitch":{"steps":[{"cents":-50},{"cents":-25},{}],"hold":true}},"release":1,"vibrato":{"cents":15,"hz":6,"from":10}},"ranges":[{"from":62,"sound":{"lanes":{"volume":{"steps":[9,12,13,13,13],"loop":4},"pitch":{"steps":[{"cents":-50},{"cents":-25},{}],"hold":true}},"release":1,"vibrato":{"cents":15,"hz":6,"from":10}}}],"labels":{"settings":{"volume":"9C","buzz":{"shape":12,"tone":true,"from":2},"slide":{"cents":-50,"frames":2},"vibrato":{"cents":15,"hz":6,"from":10},"lite":{"volume":"9CDD|D","slide":{"cents":-50,"frames":2},"vibrato":{"cents":15,"hz":6,"from":10},"fade":1},"ranges":[{"from":62,"sound":{"volume":"9CDD|D","slide":{"cents":-50,"frames":2},"vibrato":{"cents":15,"hz":6,"from":10},"fade":1}}]}}},
    // hiss out, level back to the design's: -24.7 to -24.7 dB (-29.3 at the family's level)
    tinWhistle: {"lanes":{"volume":{"steps":[10,12,13,13],"loop":3}},"release":1,"vibrato":{"cents":8,"hz":6,"from":10},"labels":{"settings":{"volume":"ACD|D","fade":1,"vibrato":{"cents":8,"hz":6,"from":10}}}},
    // buzz to 73, Lite above, Lite level back to the design's: -24.1 to -24.1 dB (-28.6 at the family's level)
    outrunLead: {"volume":"F","buzz":{"shape":8,"tone":true,"ratio":2},"glide":4,"vibrato":{"cents":20,"hz":6,"from":20},"lite":{"volume":"FEDD|D","fade":2,"glide":4,"vibrato":{"cents":20,"hz":6,"from":20}},"ranges":[{"from":74,"sound":{"volume":"FEDD|D","fade":2,"glide":4,"vibrato":{"cents":20,"hz":6,"from":20}}}]},
    // buzz to 48, Lite above, Lite level back to the design's: -24.0 to -24.0 dB (-28.5 at the family's level)
    darkLead: {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":10,"tone":true,"restart":true},{"shape":10,"tone":true}],"hold":true},"pitch":{"steps":[{"cents":-100},{"cents":-75},{"cents":-50},{"cents":-25},{}],"hold":true}},"vibrato":{"cents":15,"hz":4.5,"from":16},"buzz":{"shape":10,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,13,13,13],"loop":4},"pitch":{"steps":[{"cents":-100},{"cents":-75},{"cents":-50},{"cents":-25},{}],"hold":true}},"release":2,"vibrato":{"cents":15,"hz":4.5,"from":16}},"ranges":[{"from":49,"sound":{"lanes":{"volume":{"steps":[15,14,13,13,13],"loop":4},"pitch":{"steps":[{"cents":-100},{"cents":-75},{"cents":-50},{"cents":-25},{}],"hold":true}},"release":2,"vibrato":{"cents":15,"hz":4.5,"from":16}}}],"labels":{"settings":{"volume":"F","buzz":{"shape":10,"tone":true},"slide":{"cents":-100,"frames":4},"vibrato":{"cents":15,"hz":4.5,"from":16},"lite":{"volume":"FEDD|D","fade":2,"slide":{"cents":-100,"frames":4},"vibrato":{"cents":15,"hz":4.5,"from":16}},"ranges":[{"from":49,"sound":{"volume":"FEDD|D","fade":2,"slide":{"cents":-100,"frames":4},"vibrato":{"cents":15,"hz":4.5,"from":16}}}]}}},
    // the buzz cut at the end, buzz to 61, Lite above, Lite level and main line back to the design's: -22.4 to -22.4 dB (-29.0 at the family's level)
    tranceLead: {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":8,"tone":true,"restart":true},{"shape":8,"tone":true}],"hold":true}},"vibrato":{"cents":15,"hz":5,"from":24},"buzz":{"shape":8,"toneDetune":1,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,14,14],"loop":3},"pitch":{"steps":[{},{"semitones":12},{},{"semitones":12},{}],"hold":true}},"release":1},"ranges":[{"from":62,"sound":{"lanes":{"volume":{"steps":[15,14,14,14],"loop":3},"pitch":{"steps":[{},{"semitones":12},{},{"semitones":12},{}],"hold":true}},"release":1}}],"labels":{"settings":{"volume":"F","buzz":{"shape":8,"tone":true,"toneDetune":1},"vibrato":{"cents":15,"hz":5,"from":24},"lite":{"volume":"FEE|E","arp":{"steps":[0,12],"speed":1,"frames":4},"fade":1},"ranges":[{"from":62,"sound":{"volume":"FEE|E","arp":{"steps":[0,12],"speed":1,"frames":4},"fade":1}}]}}},
    // the buzz cut at the end, buzz to 61, Lite above, Lite level and main line back to the design's: -22.4 to -22.4 dB (-29.0 at the family's level)
    trumpet: {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{},{"shape":8,"tone":true,"restart":true},{"shape":8,"tone":true}],"hold":true},"pitch":{"steps":[{"cents":-30},{"cents":-15},{}],"hold":true}},"vibrato":{"cents":15,"hz":5.5,"from":16},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[13,15,15,14,14],"loop":4},"pitch":{"steps":[{"cents":-30},{"cents":-15},{}],"hold":true}},"release":1,"vibrato":{"cents":15,"hz":5.5,"from":16}},"ranges":[{"from":62,"sound":{"lanes":{"volume":{"steps":[13,15,15,14,14],"loop":4},"pitch":{"steps":[{"cents":-30},{"cents":-15},{}],"hold":true}},"release":1,"vibrato":{"cents":15,"hz":5.5,"from":16}}}],"labels":{"settings":{"volume":"F","buzz":{"shape":8,"tone":true,"from":1},"slide":{"cents":-30,"frames":2},"vibrato":{"cents":15,"hz":5.5,"from":16},"lite":{"volume":"DFFE|E","slide":{"cents":-30,"frames":2},"vibrato":{"cents":15,"hz":5.5,"from":16},"fade":1},"ranges":[{"from":62,"sound":{"volume":"DFFE|E","slide":{"cents":-30,"frames":2},"vibrato":{"cents":15,"hz":5.5,"from":16},"fade":1}}]}}},
    // hiss out, the buzz cut at the end, buzz to 61, Lite above, Lite level and main line back to the design's: -22.6 to -22.6 dB (-29.3 at the family's level)
    saxophone: {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":12,"tone":true,"restart":true},{"shape":12,"tone":true}],"hold":true},"pitch":{"steps":[{"cents":-40},{"cents":-20},{}],"hold":true}},"vibrato":{"cents":20,"hz":5,"from":14},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[8,11,13,14,14,14],"loop":5},"pitch":{"steps":[{"cents":-40},{"cents":-20},{}],"hold":true}},"release":1,"vibrato":{"cents":20,"hz":5,"from":14}},"ranges":[{"from":62,"sound":{"lanes":{"volume":{"steps":[8,11,13,14,14,14],"loop":5},"pitch":{"steps":[{"cents":-40},{"cents":-20},{}],"hold":true}},"release":1,"vibrato":{"cents":20,"hz":5,"from":14}}}],"labels":{"settings":{"volume":"F","buzz":{"shape":12,"tone":true},"slide":{"cents":-40,"frames":2},"vibrato":{"cents":20,"hz":5,"from":14},"lite":{"volume":"8BDEE|E","slide":{"cents":-40,"frames":2},"vibrato":{"cents":20,"hz":5,"from":14},"fade":1},"ranges":[{"from":62,"sound":{"volume":"8BDEE|E","slide":{"cents":-40,"frames":2},"vibrato":{"cents":20,"hz":5,"from":14},"fade":1}}]}}},
    // the buzz cut at the end, buzz to 61, Lite above, Lite level and main line back to the design's: -24.7 to -24.7 dB (-29.3 at the family's level)
    harmonica: {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":10,"tone":true,"restart":true},{"shape":10,"tone":true}],"hold":true},"pitch":{"steps":[{"cents":-60},{"cents":-45},{"cents":-30},{"cents":-15},{}],"hold":true}},"vibrato":{"cents":20,"hz":5,"from":12},"buzz":{"shape":10,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[9,12,13,13],"loop":3},"pitch":{"steps":[{"cents":-60},{"cents":-45},{"cents":-30},{"cents":-15},{}],"hold":true}},"release":1,"vibrato":{"cents":20,"hz":5,"from":12}},"ranges":[{"from":62,"sound":{"lanes":{"volume":{"steps":[9,12,13,13],"loop":3},"pitch":{"steps":[{"cents":-60},{"cents":-45},{"cents":-30},{"cents":-15},{}],"hold":true}},"release":1,"vibrato":{"cents":20,"hz":5,"from":12}}}],"labels":{"settings":{"volume":"F","buzz":{"shape":10,"tone":true},"slide":{"cents":-60,"frames":4},"vibrato":{"cents":20,"hz":5,"from":12},"lite":{"volume":"9CD|D","slide":{"cents":-60,"frames":4},"vibrato":{"cents":20,"hz":5,"from":12},"fade":1},"ranges":[{"from":62,"sound":{"volume":"9CD|D","slide":{"cents":-60,"frames":4},"vibrato":{"cents":20,"hz":5,"from":12},"fade":1}}]}}},
    // hiss out, release faded, level back to the design's: -24.7 to -24.2 dB (-28.7 at the family's level)
    rockOrgan: {"lanes":{"volume":{"steps":[15,13,13,13],"loop":3},"pitch":{"steps":[{},{"semitones":12}],"loop":0}},"release":1,"vibrato":{"cents":10,"hz":6.5,"from":0},"labels":{"settings":{"volume":"FDD|D","arp":{"steps":[0,12],"speed":1},"vibrato":{"cents":10,"hz":6.5,"from":0},"fade":1}}},
    // hiss out: -30.2 to -28.8 dB
    piano: {"lanes":{"volume":{"steps":[15,14,13,12,11,10,9,9,8,8,7,7,7,6,6,6,5,5,5,4,4,4,3,3],"hold":true}},"release":2,"labels":{"settings":{"volume":"FEDCBA998877766655544433","fade":2}}},
    // the buzz cut at the end, buzz to 40, Lite above, Lite level and main line back to the design's: -23.6 to -23.6 dB (-28.1 at the family's level)
    overdrivenGuitar: {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":8,"tone":true,"restart":true},{"shape":8,"tone":true}],"hold":true}},"vibrato":{"cents":15,"hz":5.5,"from":15},"buzz":{"shape":8,"detune":1,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,15,14,14,13,13,13],"loop":6}},"release":1,"vibrato":{"cents":15,"hz":5.5,"from":15}},"ranges":[{"from":41,"sound":{"lanes":{"volume":{"steps":[15,15,14,14,13,13,13],"loop":6}},"release":1,"vibrato":{"cents":15,"hz":5.5,"from":15}}}],"labels":{"settings":{"volume":"F","buzz":{"shape":8,"tone":true,"detune":1},"vibrato":{"cents":15,"hz":5.5,"from":15},"lite":{"volume":"FFEEDD|D","vibrato":{"cents":15,"hz":5.5,"from":15},"fade":1},"ranges":[{"from":41,"sound":{"volume":"FFEEDD|D","vibrato":{"cents":15,"hz":5.5,"from":15},"fade":1}}]}}},
    // hiss out: -34.7 to -31.2 dB
    pizzicatoStrings: {"lanes":{"volume":{"steps":[15,12,9,6,4,2],"hold":true}},"labels":{"settings":{"volume":"FC9642"}}},
    // the buzz cut at the end, buzz to 61, Lite above, Lite level and main line back to the design's: -24.6 to -24.6 dB (-26.8 at the family's level)
    accordion: {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":12,"tone":true,"restart":true},{"shape":12,"tone":true}],"hold":true}},"vibrato":{"cents":6,"hz":6,"from":0},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[11,13,13,13],"loop":3},"pitch":{"steps":[{},{"semitones":12}],"loop":0}},"release":1},"ranges":[{"from":62,"sound":{"lanes":{"volume":{"steps":[11,13,13,13],"loop":3},"pitch":{"steps":[{},{"semitones":12}],"loop":0}},"release":1}}],"labels":{"settings":{"volume":"F","buzz":{"shape":12,"tone":true},"vibrato":{"cents":6,"hz":6,"from":0},"lite":{"volume":"BDD|D","arp":{"steps":[0,12],"speed":1},"fade":1},"ranges":[{"from":62,"sound":{"volume":"BDD|D","arp":{"steps":[0,12],"speed":1},"fade":1}}]}}},
    // level +1: -29.3 to -26.8 dB
    neonPad: {"lanes":{"volume":{"steps":[4,6,8,10,12,12,12],"loop":6},"pitch":{"steps":[{},{},{"semitones":7},{"semitones":7},{"semitones":12},{"semitones":12}],"loop":0}},"release":6,"vibrato":{"cents":8,"hz":4,"from":0},"labels":{"settings":{"volume":"468ACC|C","fade":6,"arp":{"steps":[0,7,12],"speed":2},"vibrato":{"cents":8,"hz":4,"from":0},"thicken":{"cents":6}}}},
    // level +2: -31.4 to -26.8 dB
    coldPad: {"lanes":{"volume":{"steps":[4,6,8,10,12,12,12],"loop":6},"pitch":{"steps":[{},{},{},{"semitones":3},{"semitones":3},{"semitones":3},{"semitones":7},{"semitones":7},{"semitones":7}],"loop":0}},"release":8,"vibrato":{"cents":6,"hz":3,"from":0},"labels":{"settings":{"volume":"468ACC|C","fade":8,"arp":{"steps":[0,3,7],"speed":3},"vibrato":{"cents":6,"hz":3,"from":0}}}},
    // hiss out: -34.5 to -31.1 dB
    arpPluck: {"lanes":{"volume":{"steps":[15,12,9,7,5],"loop":4}},"release":1,"labels":{"settings":{"volume":"FC97|5","fade":1}}},
    // hiss out, release faded: -31.3 to -29.5 dB
    chordStab: {"lanes":{"volume":{"steps":[15,14,12,9,7],"hold":true},"pitch":{"steps":[{},{"semitones":4},{"semitones":7}],"loop":0}},"release":1,"labels":{"settings":{"volume":"FEC97","arp":{"steps":[0,4,7],"speed":1},"fade":1}}},
    // hiss out: -33.3 to -30.6 dB
    harpsichord: {"lanes":{"volume":{"steps":[15,13,11,9,8,7,6,5,4,3,2],"hold":true},"pitch":{"steps":[{"semitones":12},{}],"hold":true}},"labels":{"settings":{"volume":"FDB98765432","pitch":[12,0]}}},
    // release faded, level back to the design's: -23.7 to -23.7 dB (-28.0 at the family's level)
    tremoloOrgan: {"lanes":{"volume":{"steps":[14,12,14,12,14,12],"loop":4},"pitch":{"steps":[{},{"semitones":12}],"loop":0}},"release":1,"labels":{"settings":{"volume":"ECEC|EC","arp":{"steps":[0,12],"speed":1},"fade":1}}},
    // release faded, buzz never in tune: its Lite alone, level back to the design's: -22.6 to -22.6 dB (-26.9 at the family's level)
    trombone: {"lanes":{"volume":{"steps":[11,13,14,14,14],"loop":4},"pitch":{"steps":[{"cents":-100},{"cents":-75},{"cents":-50},{"cents":-25},{}],"hold":true}},"release":1,"labels":{"settings":{"volume":"BDEE|E","slide":{"cents":-100,"frames":4},"fade":1}}},
    // hiss out: -34.8 to -31.2 dB
    mutedGuitar: {"lanes":{"volume":{"steps":[15,12,8,5,2],"hold":true}},"labels":{"settings":{"volume":"FC852"}}},
    // hiss out, level back to the design's: -26.4 to -25.9 dB (-30.4 at the family's level)
    bassPicked: {"lanes":{"volume":{"steps":[15,14,14,13,13,12,12,11,11],"loop":8}},"release":2,"labels":{"settings":{"volume":"FEEDDCCB|B","fade":2}}},
    // the buzz cut at the end, buzz to 52, Lite above, Lite level back to the design's: -24.7 to -24.7 dB, its buzz; the Lite at F3 -31.4 to -24.6 dB
    cello: {"lanes":{"volume":{"steps":[6,8,10],"hold":true},"buzz":{"steps":[{},{},{},{"shape":12,"restart":true},{"shape":12}],"hold":true}},"vibrato":{"cents":15,"hz":5,"from":14},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[6,8,10,12,13,13],"loop":5}},"release":3,"vibrato":{"cents":15,"hz":5,"from":14}},"ranges":[{"from":53,"sound":{"lanes":{"volume":{"steps":[6,8,10,12,13,13],"loop":5}},"release":3,"vibrato":{"cents":15,"hz":5,"from":14}}}],"labels":{"settings":{"volume":"68A","buzz":{"shape":12,"from":3},"vibrato":{"cents":15,"hz":5,"from":14},"lite":{"volume":"68ACD|D","fade":3,"vibrato":{"cents":15,"hz":5,"from":14}},"ranges":[{"from":53,"sound":{"volume":"68ACD|D","fade":3,"vibrato":{"cents":15,"hz":5,"from":14}}}]}}},
    // hiss out, level back to the design's: -29.8 to -28.7 dB (-30.8 at the family's level)
    steelGuitar: {"lanes":{"volume":{"steps":[15,14,13,12,11,10,9,9,8,8,7,7,6,6,5,5,4],"hold":true},"pitch":{"steps":[{"semitones":12},{}],"hold":true}},"release":3,"labels":{"settings":{"volume":"FEDCBA99887766554","fade":3,"pitch":[12,0]}}},
    // hiss out: -32.7 to -30.4 dB
    uprightBass: {"lanes":{"volume":{"steps":[15,13,11,10,9,8,7,6,5],"loop":8},"pitch":{"steps":[{"semitones":12},{}],"hold":true}},"release":2,"labels":{"settings":{"volume":"FDBA9876|5","fade":2,"pitch":[12,0]}}},
    // the buzz cut at the end, buzz to 47, Lite above: -24.7 to -24.7 dB
    octaveBass: {"lanes":{"volume":{"steps":[15],"hold":true},"buzz":{"steps":[{"shape":8,"restart":true},{"shape":8}],"hold":true},"pitch":{"steps":[{},{},{},{},{},{},{},{},{},{},{},{},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12}],"loop":0}},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":{"steps":[15,14,12,9,8],"loop":4},"pitch":{"steps":[{},{},{},{},{},{},{},{},{},{},{},{},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12}],"loop":0}},"release":1},"ranges":[{"from":48,"sound":{"lanes":{"volume":{"steps":[15,14,12,9,8],"loop":4},"pitch":{"steps":[{},{},{},{},{},{},{},{},{},{},{},{},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12},{"semitones":12}],"loop":0}},"release":1}}],"labels":{"settings":{"volume":"F","buzz":{"shape":8},"arp":{"steps":[0,12],"speed":12},"lite":{"volume":"FEC9|8","fade":1,"arp":{"steps":[0,12],"speed":12}},"ranges":[{"from":48,"sound":{"volume":"FEC9|8","fade":1,"arp":{"steps":[0,12],"speed":12}}}]}}},
    // hiss out, level back to the design's: -29.9 to -28.9 dB (-30.9 at the family's level)
    slapBass: {"lanes":{"volume":{"steps":[15,15,12,9,7,5],"loop":5},"pitch":{"steps":[{"semitones":12},{}],"hold":true}},"release":1,"labels":{"settings":{"volume":"FFC97|5","fade":1,"pitch":[12,0]}}},
    // The Drone and the Space drone play their triangle design, the release
    // cut (D0k's ruling, 8 December 2026; on the saw for a while that day).
    // release faded, level +3: -37.4 to -30.4 dB
    transmission: {"lanes":{"volume":{"steps":[15,11,15,11,15,11,11],"loop":6},"switches":{"steps":[{"tone":true,"noise":true}],"hold":true},"noise":{"steps":[1],"hold":true}},"release":1,"labels":{"settings":{"volume":"FBFBFB|B","noise":{"period":1,"all":true},"fade":1}}},
    // release faded, level back to the design's: -24.6 to -24.6 dB (-29.3 at the family's level)
    alarm: {"lanes":{"volume":{"steps":[13,13,13,13,13],"loop":4},"pitch":{"steps":[{},{},{},{},{},{},{},{},{"semitones":6},{"semitones":6},{"semitones":6},{"semitones":6},{"semitones":6},{"semitones":6},{"semitones":6},{"semitones":6}],"loop":0}},"release":1,"labels":{"settings":{"volume":"DDDD|D","arp":{"steps":[0,6],"speed":8},"fade":1}}},
    // level +1: -30.5 to -28.2 dB
    sweep: {"lanes":{"volume":{"steps":[10,11,12,12,12,12,12,11,11],"loop":8},"pitch":{"steps":[{"cents":-1200},{"cents":-1152},{"cents":-1104},{"cents":-1056},{"cents":-1008},{"cents":-960},{"cents":-912},{"cents":-864},{"cents":-816},{"cents":-768},{"cents":-720},{"cents":-672},{"cents":-624},{"cents":-576},{"cents":-528},{"cents":-480},{"cents":-432},{"cents":-384},{"cents":-336},{"cents":-288},{"cents":-240},{"cents":-192},{"cents":-144},{"cents":-96},{"cents":-48},{}],"hold":true}},"release":6,"labels":{"settings":{"volume":"ABCCCCCB|B","fade":6,"slide":{"cents":-1200,"frames":25}}}}
  };
  Object.keys(TUNED).forEach(function (id) { sounds[id].design = sounds[id].sound; sounds[id].sound = settingsOf(TUNED[id]); sounds[id].form = formOf(TUNED[id]); });

  // ---- Drum kits: one choice each (simple-mode.md 2.2), the kits the drum grid plays.
  families.push({ id: 'kits', kits: true, sounds: (presets.KITS || []).slice() });

  // The families above are the earlier sounds: shown after the chip
  // library's, as a group of their own, until the starters and lessons are
  // re-voiced.
  families.forEach(function (f) { f.earlier = true; });

  // A sound with its level moved by whole steps: every level of its volume
  // line (and of its tone-only version's) moved alike, kept from 1 to 15;
  // silence stays silent and a level heard stays heard. Its shape is kept;
  // only how loud it is changes.
  function shiftLevel(sound, step) {
    if (!step) return sound;
    var line = function (text) {
      return text.replace(/[0-9A-F]/g, function (c) {
        var v = parseInt(c, 16);
        return (v === 0 ? 0 : Math.max(1, Math.min(15, v + step))).toString(16).toUpperCase();
      });
    };
    var out = JSON.parse(JSON.stringify(sound));
    out.volume = line(out.volume);
    if (out.lite && out.lite.volume) out.lite.volume = line(out.lite.volume);
    return out;
  }
  presets.shiftLevel = shiftLevel;

  // ---- The chip library (chip-library.js, loaded just before this file):
  // its families first, each in groups by type. A row's sixth item, where
  // there is one, is its level step: the sounds of a family are heard at a
  // like level (the loudest 0.4 s of a held note, as the scene
  // shortlist page measured them), each moved by whole steps as near the
  // family's level as its shape allows, never above 15.
  var chip = (presets.chipLibrary || []).map(function (row) {
    var f = { id: row[0], sounds: [] };
    f.groups = row[1].map(function (g) {
      return { id: g[0], sounds: g[1].map(function (s) {
        sounds[s[0]] = { id: s[0], name: s[1], family: row[0], range: [s[2], s[3]], sound: settingsOf(s[4]), form: s[4], level: s[5] || 0, unlevelled: s[4].labels.unlevelled || s[4].labels.settings };
        f.sounds.push(s[0]);
        return s[0];
      }) };
    });
    return f;
  });

  presets.library = { families: chip.concat(families), sounds: sounds };
  // The sounds that break the rule for our own songs (D0k, 8 December 2026):
  // hiss that swells up in a drum or an effect, or any hiss in a melodic
  // sound, on the 128K or the Pentagon [M: tests/helpers/harsh-hiss.js, 8
  // December 2026]. No shipped song uses one; they stay for users until the
  // pruning ruling. The Honky-tonk piano's design, back by D0k's marks (8
  // December 2026), has hiss: marked so. Loud is good (D0k, the same day):
  // the five marked only for staying loud (level C or above on more than 6
  // frames, a cap since withdrawn) are no longer marked: hatToneHiss1,
  // effectToneHiss4, effectHiss1, effectHiss2 and effectHiss4.
  presets.library.harshHiss = [
    'buzzPluckBass', 'cleanGuitar', 'viola', 'piccolo', 'choir', 'banjo', 'recorder', 'marimba', 'honkyTonk',
    'xylophone', 'kalimba', 'transmission', 'leadArp1', 'leadArp8', 'leadArp9', 'leadArp10', 'leadBuzz1',
    'leadBuzz2', 'leadBuzz3', 'leadBuzz4', 'leadBuzz7', 'leadBuzz8', 'leadToneHiss1', 'leadToneHiss2',
    'leadToneHiss3', 'leadToneHiss4', 'leadToneHiss6', 'leadToneHiss8', 'leadToneHiss10', 'bassArp2',
    'bassArp3', 'bassArp4', 'bassArp5', 'bassArp6', 'bassBuzz1', 'bassBuzz6', 'bassBuzz7', 'bassToneHiss1',
    'bassToneHiss2', 'bassToneHiss3', 'bassToneHiss4', 'bassToneHiss5', 'bassToneHiss7', 'padArp1', 'padBuzz3',
    'snareArp8', 'snareBuzz3', 'snareToneHiss1', 'snareHiss2', 'hatArp6', 'hatBuzz1', 'hatToneHiss5',
    'hatHiss1', 'hatHiss2', 'effectArp5', 'effectArp6', 'effectToneHiss6'
  ];
})();
