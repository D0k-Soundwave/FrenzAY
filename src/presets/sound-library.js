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
  // the 128K's clock, its settings kept as labels, written in the written
  // form (core.soundForm.read; docs/04-file-formats.md, "The written sound
  // form": a run of equal steps written once, a label read from the lanes
  // written "="). The entry keeps the form (`form`) and, until songs store
  // the lane form, hands a song the settings it was made with (`sound`,
  // its labels), from which the sequencer writes the same lanes. A sound
  // the lane form does not hold yet (a glide from the note before) and a
  // tuned sound's `design` are kept as settings (`form` null).
  var entryOf = function (s) {
    var form = s && s.lanes ? App.core.soundForm.read(s) : null;
    return { form: form, sound: form ? form.labels.settings : s };
  };
  var sounds = {};
  var families = [];
  // A family: its id, and its sounds as [id, name, range or null, sound],
  // or, for the chip classics, its groups as [groupId, [sounds...]].
  function family(id, list, groups) {
    var f = { id: id, sounds: [] };
    var add = function (row) {
      var e = entryOf(row[3]);
      sounds[row[0]] = { id: row[0], name: row[1], family: id, range: row[2] ? range(row[2]) : null, sound: e.sound, form: e.form };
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
      ['sawBuzzBass', 'Saw buzz bass', 'C1-C4', {"lanes":{"volume":"F","buzz":["8r","8"]},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FEDDCC|C"},"release":2},"labels":{"settings":{"volume":"F","buzz":"=","lite":{"volume":"=","fade":2}}}}],
      ['roundBuzzBass', 'Round buzz bass', 'C1-C4', {"lanes":{"volume":"F","buzz":["Ar","A"]},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"DDCCBB|B"},"release":2},"labels":{"settings":{"volume":"F","buzz":"=","lite":{"volume":"=","fade":2}}}}],
      ['brightBuzzBass', 'Bright buzz bass', 'C1-C4', {"lanes":{"volume":"F","buzz":["Cr","C"]},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FEDDCC|C"},"release":2},"labels":{"settings":{"volume":"F","buzz":"=","lite":{"volume":"=","fade":2}}}}],
      ['softBuzzBass', 'Soft buzz bass', 'C1-C4', {"lanes":{"volume":"F","buzz":["Er","E"]},"buzz":{"shape":14,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"DDCCBB|B"},"release":2},"labels":{"settings":{"volume":"F","buzz":"=","lite":{"volume":"=","fade":2}}}}],
      ['buzzPluckBass', 'Buzz pluck bass', 'C1-C4', {"lanes":{"volume":"F(6)9876|5","switches":"31","noise":"6","buzz":["8r",[5,"8"],"-"]},"release":2,"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FEDDCC9876|5"},"release":2},"labels":{"settings":{"volume":"=","fade":2,"buzz":"=","noise":"=","lite":{"volume":"=","fade":2}}}}],
      ['syncBass', 'Sync bass', 'C2-C4', {"lanes":{"volume":"F","buzz":["8tr","8t"]},"buzz":{"shape":8,"ratio":2,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FEDD|D"},"release":2},"labels":{"settings":{"volume":"F","buzz":"=","lite":{"volume":"=","fade":2}}}}]
    ]],
    ['buzzLead', [
      ['sawLead', 'Saw lead', 'C3-C6', {"lanes":{"volume":"F","buzz":["8tr","8t"]},"vibrato":{"cents":15,"hz":6,"from":10},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FEDD|D"},"release":2,"vibrato":{"cents":15,"hz":6,"from":10}},"labels":{"settings":{"volume":"F","buzz":"=","vibrato":"=","lite":{"volume":"=","fade":2,"vibrato":"="}}}}],
      ['hollowLead', 'Hollow lead', 'C3-C6', {"lanes":{"volume":"F","buzz":["Atr","At"]},"vibrato":{"cents":12,"hz":5,"from":12},"buzz":{"shape":10,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FEDD|D"},"release":2,"vibrato":{"cents":12,"hz":5,"from":12}},"labels":{"settings":{"volume":"F","buzz":"=","vibrato":"=","lite":{"volume":"=","fade":2,"vibrato":"="}}}}],
      ['syncLead', 'Sync lead', 'C3-C6', {"lanes":{"volume":"F","buzz":["8tr","8t"],"pitch":["-100c","-50c",0]},"buzz":{"shape":8,"ratio":2,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FEDD|D","pitch":["-100c","-50c",0]},"release":2},"labels":{"settings":{"volume":"F","buzz":"=","slide":"=","lite":{"volume":"=","fade":2,"slide":"="}}}}],
      ['screamer', 'Screamer', 'C4-C6', {"lanes":{"volume":"F","buzz":["Ctr","Ct"]},"vibrato":{"cents":30,"hz":7,"from":6},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FEDD|D"},"release":2,"vibrato":{"cents":30,"hz":7,"from":6}},"labels":{"settings":{"volume":"F","buzz":"=","vibrato":"=","lite":{"volume":"=","fade":2,"vibrato":"="}}}}]
    ]],
    ['squareLead', [
      ['squareLead', 'Square lead', 'C3-C7', {"lanes":{"volume":"FEDD|D"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}}],
      ['vibratoLead', 'Vibrato lead', 'C3-C7', {"lanes":{"volume":"FEDD|D"},"release":2,"vibrato":{"cents":20,"hz":6,"from":12},"labels":{"settings":{"volume":"=","fade":2,"vibrato":"="}}}],
      ['slideLead', 'Slide lead', 'C3-C6', {"lanes":{"volume":"EEDD|D","pitch":["-200c","-133.33333333333334c","-66.66666666666667c",0]},"release":3,"labels":{"settings":{"volume":"=","fade":3,"slide":"="}}}],
      ['softLead', 'Soft lead', 'C4-C7', {"lanes":{"volume":"69BCD|D"},"release":3,"vibrato":{"cents":10,"hz":5,"from":14},"labels":{"settings":{"volume":"=","fade":3,"vibrato":"="}}}],
      ['thinLead', 'Thin lead', 'C4-C7', {"lanes":{"volume":"FFEE|E","switches":"|19"},"release":2,"labels":{"settings":{"volume":"=","fade":2,"gate":{"on":1,"off":1}}}}],
      ['bell', 'Bell', 'C4-C7', {"lanes":{"volume":"FDB98765|4","pitch":[0,24,0,24,0]},"release":4,"labels":{"settings":{"volume":"=","fade":4,"arp":{"steps":[0,24],"speed":1,"frames":4}}}}],
      ['staccatoPluck', 'Staccato pluck', 'C3-C6', { volume: 'FC963', noise: noise(3, [0]) }],
      // Theremin-like (more-styles.md 2.2): in from two semitones under, wide slow vibrato [A].
      ['ghostWail', 'Ghost wail', 'C4-C6', {"lanes":{"volume":"3579BCC|C","pitch":["-200c","-180c","-160c","-140c","-120c","-100c","-80c","-60c","-40c","-20c",0]},"release":8,"vibrato":{"cents":40,"hz":4,"from":10},"labels":{"settings":{"volume":"=","fade":8,"slide":"=","vibrato":"="}}}]
    ]],
    ['chordPad', [
      ['majorArpeggio', 'Major arpeggio', 'C3-C6', {"lanes":{"volume":"EDDC|C","pitch":["|",0,4,7]},"release":2,"labels":{"settings":{"volume":"=","fade":2,"arp":"="}}}],
      ['minorArpeggio', 'Minor arpeggio', 'C3-C6', {"lanes":{"volume":"EDDC|C","pitch":["|",0,3,7]},"release":2,"labels":{"settings":{"volume":"=","fade":2,"arp":"="}}}],
      ['seventhArpeggio', 'Seventh arpeggio', 'C3-C6', {"lanes":{"volume":"EDDC|C","pitch":["|",0,4,7,10]},"release":2,"labels":{"settings":{"volume":"=","fade":2,"arp":"="}}}],
      ['powerArpeggio', 'Power arpeggio', 'C2-C5', {"lanes":{"volume":"FEEE|E","pitch":["|",0,7,12]},"release":2,"labels":{"settings":{"volume":"=","fade":2,"arp":"="}}}],
      ['slowArpeggioPad', 'Slow arpeggio pad', 'C3-C6', {"lanes":{"volume":"579BCC|C","pitch":["|",0,0,4,4,7,7,12,12]},"release":4,"vibrato":{"cents":8,"hz":4,"from":0},"labels":{"settings":{"volume":"=","fade":4,"arp":{"steps":[0,4,7,12],"speed":2},"vibrato":"="}}}],
      ['chordStab', 'Chord stab', 'C3-C6', { volume: 'FEC97', arp: arp([0, 4, 7]), noise: noise(4, [0]) }]
    ]],
    ['gated', [
      ['gatedPad', 'Gated pad', 'C3-C6', {"lanes":{"volume":"DDDD|D","switches":"|111999","pitch":["|",0,7]},"release":3,"labels":{"settings":{"volume":"=","fade":3,"arp":"=","gate":{"on":3,"off":3}}}}],
      ['tremoloOrgan', 'Tremolo organ', 'C2-C6', { volume: 'ECEC|EC', arp: arp([0, 12]) }],
      ['stutterLead', 'Stutter lead', 'C3-C6', {"lanes":{"volume":"FFFF|F","switches":"|199"},"labels":{"settings":{"volume":"=","gate":{"on":1,"off":2}}}}],
      ['echoPluck', 'Echo pluck', 'C3-C6', {"lanes":{"volume":"F96300963|0"},"labels":{"settings":{"volume":"="}}}]
    ]],
    ['moving', [
      ['buzzRestart', 'Buzz restart', 'C1-C4', {"lanes":{"volume":"F","buzz":[[2,"8r"]]},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FEDDCC|C"},"release":2},"labels":{"settings":{"volume":"F","buzz":{"shape":8,"restartEvery":true},"lite":{"volume":"=","fade":2}}}}],
      // The buzz period up 3% over the first half of the note and back.
      ['buzzSweep', 'Buzz sweep', 'C1-C4', {"lanes":{"volume":"F","buzz":["8r","8"]},"buzz":{"shape":8,"sweep":0.03,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FEDDCC|C"},"release":2},"labels":{"settings":{"volume":"F","buzz":"=","lite":{"volume":"=","fade":2}}}}],
      // The tone one period sharp of the buzz: slow beating.
      ['buzzChorus', 'Buzz chorus', 'C1-C4', {"lanes":{"volume":"F","buzz":["8tr","8t"]},"buzz":{"shape":8,"toneDetune":-1,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FEDDCC|C"},"release":2},"labels":{"settings":{"volume":"F","buzz":"=","lite":{"volume":"=","fade":2}}}}],
      // One slow rise of the buzz, 2 seconds, for intros and risers.
      ['reverseSwell', 'Reverse swell', 'C1-C7', {"lanes":{"volume":"F","buzz":["Dr","D"]},"buzz":{"shape":13,"fixedPeriod":13855},"lite":{"lanes":{"volume":"123456789ABCDEF|F"}},"labels":{"settings":{"volume":"F","buzz":{"shape":13,"seconds":2},"lite":{"volume":"="}}}}]
    ]]
  ]);

  // ---- Band (real-instruments.md 4.1)
  family('band', [
    ['bassFingered', 'Bass guitar (fingered)', 'E1-G3', {"lanes":{"volume":"F","buzz":["-","Er","E"]},"buzz":{"shape":14,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FDCBA99|8"},"release":2},"labels":{"settings":{"volume":"F","buzz":"=","lite":{"volume":"=","fade":2}}}}],
    ['bassPicked', 'Bass guitar (picked)', 'E1-G3', { volume: 'FEEDDCCB|B', fade: 2, noise: noise(6, [0]) }],
    ['slapBass', 'Slap bass', 'E1-G3', { volume: 'FFC97|5', fade: 1, pitch: [12, 0], noise: noise(3, [0]) }],
    ['cleanGuitar', 'Clean guitar', 'E2-E5', {"lanes":{"volume":"FEDCBBA998877665|5","switches":"31","noise":"4"},"release":3,"labels":{"settings":{"volume":"=","fade":3,"noise":"="}}}],
    ['mutedGuitar', 'Muted guitar', 'E2-E4', { volume: 'FC852', noise: noise(4, [0]) }],
    ['overdrivenGuitar', 'Overdriven guitar', 'E2-C5', { volume: 'F', buzz: { shape: 8, tone: true, detune: 1 }, vibrato: vib(15, 5.5, 15), lite: { volume: 'FFEEDD|D', vibrato: vib(15, 5.5, 15) } }],
    ['powerChord', 'Power chord', 'E2-A3', {"lanes":{"volume":"F","buzz":["8tr","8t"],"pitch":["|",0,7]},"buzz":{"shape":8,"detune":1,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FFEEDD|D","pitch":["|",0,7]}},"labels":{"settings":{"volume":"F","buzz":"=","arp":"=","lite":{"volume":"=","arp":"="}}}}],
    ['leadGuitar', 'Lead guitar', 'A3-E6', {"lanes":{"volume":"DFFEE|E","pitch":["-100c","-66.66666666666667c","-33.333333333333336c",0]},"release":4,"vibrato":{"cents":25,"hz":6,"from":12},"labels":{"settings":{"volume":"=","fade":4,"slide":"=","vibrato":"="}}}],
    ['electricPiano', 'Electric piano', 'C2-C6', {"lanes":{"volume":"FDCBA9988776|6"},"release":3,"vibrato":{"cents":6,"hz":4,"from":6},"labels":{"settings":{"volume":"=","fade":3,"vibrato":"="}}}],
    ['rockOrgan', 'Rock organ', 'C2-C6', { volume: 'FDD|D', arp: arp([0, 12]), vibrato: vib(10, 6.5, 0), noise: noise(2, [0]) }],
    ['saxophone', 'Saxophone', 'A2-E5', { volume: 'F', buzz: { shape: 12, tone: true }, slide: { cents: -40, frames: 2 }, vibrato: vib(20, 5, 14), noise: noise(8, [0, 1]),
      lite: { volume: '8BDEE|E', slide: { cents: -40, frames: 2 }, vibrato: vib(20, 5, 14) } }],
    // Saw buzz on the note for three frames, then gone in two (style-palettes.md 4).
    ['palmChug', 'Palm-muted chug', 'E1-E3', {"lanes":{"volume":"FFF94|0","buzz":["8r","8","8","-"]},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FC84|0"}},"labels":{"settings":{"volume":"=","buzz":"=","lite":{"volume":"="}}}}]
  ]);

  // ---- Orchestra (real-instruments.md 4.2)
  family('orchestra', [
    ['violin', 'Violin', 'G3-E7', { volume: '579B', fade: 1, buzz: { shape: 12, tone: true, from: 4 }, vibrato: vib(20, 6, 12), noise: noise(2, [0]), lite: { volume: '579BCD|D', fade: 2, vibrato: vib(20, 6, 12) } }],
    // Its release cut, as every buzz sound's (D0k's ruling, 8 December 2026).
    ['viola', 'Viola', 'C3-E6', {"lanes":{"volume":"579B","switches":"31","noise":"2","buzz":[[4,"-"],"Ctr","Ct"]},"vibrato":{"cents":18,"hz":5.5,"from":12},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"579BCD|D"},"release":2,"vibrato":{"cents":18,"hz":5.5,"from":12}},"labels":{"settings":{"volume":"=","buzz":"=","vibrato":"=","noise":"=","lite":{"volume":"=","fade":2,"vibrato":"="}}}}],
    ['cello', 'Cello', 'C2-A4', { volume: '68A', buzz: { shape: 12, from: 3 }, vibrato: vib(15, 5, 14), lite: { volume: '68ACD|D', fade: 3, vibrato: vib(15, 5, 14) } }],
    ['doubleBass', 'Double bass (bowed)', 'E1-G3', {"lanes":{"volume":"F","buzz":["Er","E"]},"buzz":{"shape":14,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"69BC|C"},"release":3},"labels":{"settings":{"volume":"F","buzz":"=","lite":{"volume":"=","fade":3}}}}],
    ['pizzicatoStrings', 'Pizzicato strings', 'C2-C6', { volume: 'FC9642', noise: noise(3, [0]) }],
    ['stringSection', 'String section', 'C2-C6', {"lanes":{"volume":"3579BCD|D"},"release":4,"vibrato":{"cents":12,"hz":5.5,"from":10},"labels":{"settings":{"volume":"=","fade":4,"vibrato":"="}}}],
    ['flute', 'Flute', 'C4-C7', { volume: '69BC|C', fade: 2, vibrato: vib(12, 5, 14), noise: noise(1, [0]) }],
    ['piccolo', 'Piccolo', 'C5-C7', {"lanes":{"volume":"8BD|D","switches":"31","noise":"1"},"release":1,"vibrato":{"cents":8,"hz":5,"from":14},"labels":{"settings":{"volume":"=","fade":1,"vibrato":"=","noise":"="}}}],
    ['clarinet', 'Clarinet', 'E3-C6', {"lanes":{"volume":"8BD|D"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}}],
    ['oboe', 'Oboe', 'Bb3-G6', { volume: 'F', buzz: { shape: 8, tone: true }, vibrato: vib(10, 5.5, 10), lite: { volume: 'ADD|D', arp: arp([0, 12]) } }],
    ['bassoon', 'Bassoon', 'Bb1-E4', {"lanes":{"volume":"F","buzz":["8tr","8t"]},"buzz":{"shape":8,"ratio":2,"outOfTuneLite":true},"lite":{"lanes":{"volume":"9CD|D"}},"labels":{"settings":{"volume":"F","buzz":"=","lite":{"volume":"="}}}}],
    ['trumpet', 'Trumpet', 'F#3-C6', { volume: 'F', buzz: { shape: 8, tone: true, from: 1 }, slide: { cents: -30, frames: 2 }, vibrato: vib(15, 5.5, 16), lite: { volume: 'DFFE|E', slide: { cents: -30, frames: 2 }, vibrato: vib(15, 5.5, 16) } }],
    ['trombone', 'Trombone', 'E2-Bb4', { volume: 'F', buzz: { shape: 8 }, slide: { cents: -100, frames: 4 }, lite: { volume: 'BDEE|E', slide: { cents: -100, frames: 4 } } }],
    ['frenchHorn', 'French horn', 'B1-F5', {"lanes":{"volume":"79","buzz":["-","-","Ar","A"]},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"579AB|B"},"release":4},"labels":{"settings":{"volume":"=","buzz":"=","lite":{"volume":"=","fade":4}}}}],
    ['tuba', 'Tuba', 'D1-F3', {"lanes":{"volume":"F","buzz":["Er","E"]},"buzz":{"shape":14,"ratio":2,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"ACC|C"}},"labels":{"settings":{"volume":"F","buzz":{"shape":14,"endLow":true,"ratio":2},"lite":{"volume":"="}}}}],
    ['harp', 'Harp', 'C2-G6', {"lanes":{"volume":"FDBA98765433221"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}}],
    ['glockenspiel', 'Glockenspiel', 'G5-C7', {"lanes":{"volume":"FB976543221","pitch":[12,0]},"release":1,"labels":{"settings":{"volume":"=","fade":1,"pitch":"="}}}],
    // The clash between tone and buzz (2.76 times the tone's period) makes the clang.
    // Remade by D0k's marks (8 December 2026; the buzz design was bad in both
    // versions): a tone-only bell, a bright attack, a slow fall, an octave
    // flicker on its first frame, at the leads' level by the no-distortion
    // rules [M: scripts/measure-library-sounds.js, -29.3 dB at C5].
    ['tubularBell', 'Tubular bell', 'C4-G5', {"lanes":{"volume":"FDCBBAA999888777666555444333222111","pitch":[12,0]},"release":2,"labels":{"settings":{"volume":"=","fade":2,"pitch":"="}}}],
    ['choir', 'Choir "aah"', 'C3-C6', {"lanes":{"volume":"2468ABC|C","switches":"3331","noise":"1"},"release":5,"vibrato":{"cents":18,"hz":5,"from":8},"labels":{"settings":{"volume":"=","fade":5,"vibrato":"=","noise":"="}}}],
    // The Timpani drum as a sound, played at the key's notes: two semitones high, settling over three frames; tone only.
    ['tunedTimpani', 'Tuned timpani', 'C2-C4', {"lanes":{"volume":"EEDCBA9876543211|0","pitch":["200c","133.33333333333334c","66.66666666666667c",0]},"labels":{"settings":{"volume":"=","slide":"="}}}],
    // The note and a whole tone above it, two frames each; tone only (style-palettes.md 4).
    ['trillTone', 'Trill', 'C4-C7', {"lanes":{"volume":"BBBB|B","pitch":["|",0,0,2,2]},"release":2,"labels":{"settings":{"volume":"=","fade":2,"arp":{"steps":[0,2],"speed":2}}}}]
  ]);

  // ---- Folk (real-instruments.md 4.3)
  family('folk', [
    ['nylonGuitar', 'Nylon guitar', 'E2-B5', {"lanes":{"volume":"FDBA98776655443"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}}],
    ['steelGuitar', 'Steel-string guitar', 'E2-E6', { volume: 'FEDCBA99887766554', fade: 3, pitch: [12, 0], noise: noise(4, [0]) }],
    ['banjo', 'Banjo', 'C3-C6', {"lanes":{"volume":"FFB8642","switches":"31","noise":"3","pitch":[12,12,0]},"labels":{"settings":{"volume":"=","pitch":"=","noise":"="}}}],
    ['mandolin', 'Mandolin', 'G3-E6', {"lanes":{"volume":"|FB8"},"release":1,"labels":{"settings":{"volume":"=","fade":1}}}],
    ['fiddle', 'Fiddle', 'G3-E7', { volume: '9C', fade: 1, buzz: { shape: 12, tone: true, from: 2 }, slide: { cents: -50, frames: 2 }, vibrato: vib(15, 6, 10), noise: noise(2, [0]),
      lite: { volume: '9CDD|D', slide: { cents: -50, frames: 2 }, vibrato: vib(15, 6, 10) } }],
    ['tinWhistle', 'Tin whistle', 'D5-D7', { volume: 'ACD|D', fade: 1, vibrato: vib(8, 6, 10), noise: noise(1, [0]) }],
    ['recorder', 'Recorder', 'C4-D6', {"lanes":{"volume":"8BC|C","switches":"31","noise":"1"},"release":2,"labels":{"settings":{"volume":"=","fade":2,"noise":"="}}}],
    ['accordion', 'Accordion', 'F2-A5', { volume: 'F', buzz: { shape: 12, tone: true }, vibrato: vib(6, 6, 0), lite: { volume: 'BDD|D', arp: arp([0, 12]) } }],
    ['harmonica', 'Harmonica', 'C4-C7', { volume: 'F', buzz: { shape: 10, tone: true }, slide: { cents: -60, frames: 4 }, vibrato: vib(20, 5, 12),
      lite: { volume: '9CD|D', slide: { cents: -60, frames: 4 }, vibrato: vib(20, 5, 12) } }],
    // The design gives the Bagpipe no Lite version: a steady tone [A].
    ['bagpipe', 'Bagpipe', 'G4-A5', {"lanes":{"volume":"F","buzz":["8tr","8t"]},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":"DDD|D"}},"labels":{"settings":{"volume":"F","buzz":"=","lite":{"volume":"="}}}}],
    ['uprightBass', 'Upright bass', 'E1-G3', { volume: 'FDBA9876|5', fade: 2, pitch: [12, 0], noise: noise(5, [0]) }],
    ['dulcimer', 'Hammered dulcimer', 'D3-D6', {"lanes":{"volume":"FCA|97","pitch":[12,0]},"release":2,"labels":{"settings":{"volume":"=","fade":2,"pitch":"="}}}],
    ['sitar', 'Sitar', 'C3-C6', {"lanes":{"volume":"F","buzz":["8tr","8t"],"pitch":["40c","26.666666666666668c","13.333333333333334c",0]},"buzz":{"shape":8,"detune":2,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FECB|A","pitch":["40c","26.666666666666668c","13.333333333333334c",0]}},"labels":{"settings":{"volume":"F","buzz":"=","slide":"=","lite":{"volume":"=","slide":"="}}}}],
    // A grace note a whole tone above on the first frame, then the note (style-palettes.md 4).
    ['cutGrace', 'Grace note', 'C4-C7', {"lanes":{"volume":"BBBB|B","pitch":[2,0]},"release":2,"labels":{"settings":{"volume":"=","fade":2,"pitch":"="}}}]
  ]);

  // ---- Keys & mallets (real-instruments.md 4.4)
  family('keys', [
    ['piano', 'Piano', 'A1-C7', { volume: 'FEDCBA998877766655544433', fade: 2, noise: noise(3, [0]) }],
    // The single-channel version: vibrato 10 cents at 8 Hz from frame 0.
    ['honkyTonk', 'Honky-tonk piano', 'A1-C7', {"lanes":{"volume":"FEDCBA998877766655544433","switches":"31","noise":"3"},"release":2,"vibrato":{"cents":10,"hz":8,"from":0},"labels":{"settings":{"volume":"=","fade":2,"noise":"=","vibrato":"="}}}],
    ['harpsichord', 'Harpsichord', 'C2-C6', { volume: 'FDB98765432', pitch: [12, 0], noise: noise(2, [0]) }],
    ['churchOrgan', 'Church organ', 'C2-C6', {"lanes":{"volume":"BDD|D","pitch":["|",0,12,24]},"release":4,"labels":{"settings":{"volume":"=","fade":4,"arp":"="}}}],
    ['softOrgan', 'Soft organ', 'C3-C6', {"lanes":{"volume":"ACC|C"},"release":2,"vibrato":{"cents":5,"hz":6,"from":0},"labels":{"settings":{"volume":"=","fade":2,"vibrato":"="}}}],
    ['celesta', 'Celesta', 'C4-C7', {"lanes":{"volume":"FC9765432","pitch":[12,0]},"release":1,"labels":{"settings":{"volume":"=","fade":1,"pitch":"="}}}],
    ['musicBox', 'Music box', 'C5-C7', {"lanes":{"volume":"FB8654321","pitch":[24,0]},"release":1,"labels":{"settings":{"volume":"=","fade":1,"pitch":"="}}}],
    ['marimba', 'Marimba', 'C3-C6', {"lanes":{"volume":"FD9631","switches":"31","noise":"6"},"labels":{"settings":{"volume":"=","noise":"="}}}],
    ['xylophone', 'Xylophone', 'F4-C7', {"lanes":{"volume":"FC741","switches":"31","noise":"3","pitch":[12,0]},"labels":{"settings":{"volume":"=","pitch":"=","noise":"="}}}],
    ['vibraphone', 'Vibraphone', 'F3-F6', {"lanes":{"volume":"FEDC|CBAB"},"release":4,"labels":{"settings":{"volume":"=","fade":4}}}],
    ['steelDrum', 'Steel drum', 'C4-C6', {"lanes":{"volume":"F","buzz":["Atr","At"]},"buzz":{"shape":10,"ratio":1.5,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FDBA|98","pitch":[12,0]}},"labels":{"settings":{"volume":"F","buzz":"=","lite":{"volume":"=","pitch":"="}}}}],
    ['kalimba', 'Kalimba', 'C4-C6', {"lanes":{"volume":"FB864321","switches":"31","noise":"8","pitch":[12,0]},"release":1,"labels":{"settings":{"volume":"=","fade":1,"pitch":"=","noise":"="}}}],
    ['toyPiano', 'Toy piano', 'C5-C7', {"lanes":{"volume":"FA7531","pitch":[12,12,0]},"labels":{"settings":{"volume":"=","pitch":"="}}}],
    // Electric piano with a warble (more-styles.md 2.2): the octave blip on the first four frames, worn-tape wobble [A].
    ['lofiKeys', 'Lo-fi keys', 'C3-C6', {"lanes":{"volume":"EB98877|6","pitch":[0,0,12,12,0]},"release":6,"vibrato":{"cents":8,"hz":0.7,"from":0},"labels":{"settings":{"volume":"=","fade":6,"arp":{"steps":[0,12],"speed":2,"frames":4},"vibrato":"="}}}],
    // Bright, short, with an octave blip on its first frame (style-palettes.md 4).
    ['clavinet', 'Clavinet', 'C3-C6', {"lanes":{"volume":"FDA74|0","pitch":[12,0]},"labels":{"settings":{"volume":"=","pitch":"="}}}],
    // The organ's short offbeat chop (style-palettes.md 4).
    ['organBubble', 'Organ bubble', 'C3-C6', {"lanes":{"volume":"FC96|0"},"labels":{"settings":{"volume":"="}}}]
    // The Vinyl crackle made for the gaps (style-palettes.md 4) is the Lo-fi
    // kit's drum (D0k, 8 December 2026): presets/part-sounds.js.
  ]);

  // ---- Synthwave and darkwave (synthwave-darkwave.md 2 and 3)
  family('synth', [
    ['neonPad', 'Neon pad', 'C3-C6', { volume: '3579BB|B', fade: 6, arp: arp([0, 7, 12], 2), vibrato: vib(8, 4, 0), thicken: { cents: 6 } }],
    ['chorusPad', 'Chorus pad', 'C3-C6', {"lanes":{"volume":"579AA|A","pitch":["|",0,0,4,4,7,7]},"release":6,"vibrato":{"cents":12,"hz":5,"from":0},"labels":{"settings":{"volume":"=","fade":6,"arp":{"steps":[0,4,7],"speed":2},"vibrato":"=","thicken":{"cents":10}}}}],
    ['pulseBass', 'Pulse bass', 'C1-C3', {"lanes":{"volume":"F","buzz":["8r","8"]},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FEC9|8"},"release":1},"labels":{"settings":{"volume":"F","buzz":"=","lite":{"volume":"=","fade":1}}}}],
    // Note, octave, note, octave in eighths at 125 bpm (12 frames each).
    ['octaveBass', 'Octave bass', 'C1-C3', { volume: 'F', buzz: { shape: 8 }, arp: arp([0, 12], 12), lite: { volume: 'FEC9|8', fade: 1, arp: arp([0, 12], 12) } }],
    ['outrunLead', 'Outrun lead', 'C3-C6', { volume: 'F', buzz: { shape: 8, tone: true, ratio: 2 }, glide: 4, vibrato: vib(20, 6, 20), lite: { volume: 'FEDD|D', fade: 2, glide: 4, vibrato: vib(20, 6, 20) } }],
    ['arpPluck', 'Arp pluck', 'C3-C6', { volume: 'FC97|5', fade: 1, noise: noise(3, [0]) }],
    ['sunsetBell', 'Sunset bell', 'C4-C7', {"lanes":{"volume":"FDB9876|5","pitch":[0,12,0,0]},"release":4,"labels":{"settings":{"volume":"=","fade":4,"arp":{"steps":[0,12],"speed":1,"frames":3}}}}],
    ['coldPad', 'Cold pad', 'C2-C5', { volume: '2468AA|A', fade: 8, arp: arp([0, 3, 7], 3), vibrato: vib(6, 3, 0) }],
    ['postPunkBass', 'Post-punk bass', 'E1-A3', {"lanes":{"volume":"F","buzz":["Atr","At"]},"buzz":{"shape":10,"ratio":2,"detune":1,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FEDD|D"},"release":2},"labels":{"settings":{"volume":"F","buzz":"=","lite":{"volume":"=","fade":2}}}}],
    ['cathedralOrgan', 'Cathedral organ', 'C2-C5', {"lanes":{"volume":"CEEE|E","pitch":["|",0,12,19]},"release":4,"labels":{"settings":{"volume":"=","fade":4,"arp":"="}}}],
    ['darkLead', 'Dark lead', 'C3-C5', { volume: 'F', buzz: { shape: 10, tone: true }, slide: { cents: -100, frames: 4 }, vibrato: vib(15, 4.5, 16),
      lite: { volume: 'FEDD|D', fade: 2, slide: { cents: -100, frames: 4 }, vibrato: vib(15, 4.5, 16) } }],
    // The buzz period drifts by one either way every 25 frames.
    ['drone', 'Drone', 'C1-C3', {"lanes":{"volume":"F","buzz":["Ar+1","|",[24,"A+1"],[25,"A-1"],"A+1"]},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"CCCC|C"}},"labels":{"settings":{"volume":"F","buzz":{"shape":10,"endLow":true,"drift":{"by":1,"every":25}},"lite":{"volume":"="}}}}],
    // A tone fixed near 3 kHz with hiss on every frame: clanging, industrial.
    ['metallicHit', 'Metallic hit', null, {"lanes":{"volume":"FC964","switches":"3","noise":"2","pitch":["37p"]},"labels":{"settings":{"volume":"=","hz":3000,"noise":"="}}}],
    // Bright, beating "wide" lead (more-styles.md 2.2): the tone one period sharp of the buzz.
    ['tranceLead', 'Trance lead', 'C3-C6', { volume: 'F', buzz: { shape: 8, tone: true, toneDetune: 1 }, vibrato: vib(15, 5, 24),
      lite: { volume: 'FEE|E', arp: arp([0, 12], 1, 4) } }]
  ]);

  // ---- Sci-fi (more-styles.md 2.1): the new family of the Sci-fi starter.
  family('scifi', [
    // A low, slowly moving bed: the buzz period drifts by two every 30 frames.
    ['spaceDrone', 'Space drone', 'C1-C3', {"lanes":{"volume":"F","buzz":["Ar+2","|",[29,"A+2"],[30,"A-2"],"A+2"]},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"8|8"},"vibrato":{"cents":10,"hz":0.5,"from":0}},"labels":{"settings":{"volume":"F","buzz":{"shape":10,"endLow":true,"drift":{"by":2,"every":30}},"lite":{"volume":"=","vibrato":"="}}}}],
    ['starPad', 'Star pad', 'C3-C6', {"lanes":{"volume":"13579BD|D","pitch":["|",0,0,0,7,7,7,[3,14]]},"release":10,"vibrato":{"cents":6,"hz":2,"from":0},"labels":{"settings":{"volume":"=","fade":10,"arp":{"steps":[0,7,14],"speed":3},"vibrato":"="}}}],
    // Glides up an octave over the note's first 25 frames: slid in from an octave below.
    ['sweep', 'Sweep', 'C2-C5', { volume: '9ABBBBBA|A', fade: 6, slide: { cents: -1200, frames: 25 } }],
    // The note and a tritone above it, every 8 frames.
    ['alarm', 'Alarm', 'C4-C6', { volume: 'DDDD|D', arp: arp([0, 6], 8) }],
    ['beacon', 'Beacon lead', 'C4-C6', {"lanes":{"volume":"FDB|A","pitch":["-100c","-66.66666666666667c","-33.333333333333336c",0]},"release":3,"vibrato":{"cents":25,"hz":6,"from":12},"labels":{"settings":{"volume":"=","fade":3,"slide":"=","vibrato":"="}}}],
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
    staccatoPluck: {"lanes":{"volume":"FC963"},"labels":{"settings":{"volume":"="}}},
    // hiss out, level back to the design's: -26.9 to -26.9 dB (-29.3 at the family's level)
    flute: {"lanes":{"volume":"69BC|C"},"release":2,"vibrato":{"cents":12,"hz":5,"from":14},"labels":{"settings":{"volume":"=","fade":2,"vibrato":"="}}},
    // the buzz cut at the end, buzz to 61, Lite above, Lite level and main line back to the design's: -24.7 to -24.7 dB (-29.3 at the family's level)
    oboe: {"lanes":{"volume":"F","buzz":["8tr","8t"]},"vibrato":{"cents":10,"hz":5.5,"from":10},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":"ADD|D","pitch":["|",0,12]},"release":1},"ranges":[{"from":62,"sound":"lite"}],"labels":{"settings":{"volume":"F","buzz":"=","vibrato":"=","lite":{"volume":"=","arp":"=","fade":1},"ranges":[{"from":62,"sound":"lite"}]}}},
    // hiss out, buzz to 61, Lite above, Lite level back to the design's: -24.7 to -24.7 dB (-29.3 at the family's level)
    violin: {"lanes":{"volume":"579B","buzz":[[4,"-"],"Ctr","Ct"]},"vibrato":{"cents":20,"hz":6,"from":12},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"579BCD|D"},"release":2,"vibrato":{"cents":20,"hz":6,"from":12}},"ranges":[{"from":62,"sound":"lite"}],"labels":{"settings":{"volume":"=","buzz":"=","vibrato":"=","lite":{"volume":"=","fade":2,"vibrato":"="},"ranges":[{"from":62,"sound":"lite"}]}}},
    // hiss out, the buzz cut at the end, buzz to 61, Lite above, Lite level back to the design's: -24.7 to -24.7 dB (-29.3 at the family's level)
    fiddle: {"lanes":{"volume":"9C","buzz":["-","-","Ctr","Ct"],"pitch":["-50c","-25c",0]},"vibrato":{"cents":15,"hz":6,"from":10},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"9CDD|D","pitch":["-50c","-25c",0]},"release":1,"vibrato":{"cents":15,"hz":6,"from":10}},"ranges":[{"from":62,"sound":"lite"}],"labels":{"settings":{"volume":"=","buzz":"=","slide":"=","vibrato":"=","lite":{"volume":"=","slide":"=","vibrato":"=","fade":1},"ranges":[{"from":62,"sound":"lite"}]}}},
    // hiss out, level back to the design's: -24.7 to -24.7 dB (-29.3 at the family's level)
    tinWhistle: {"lanes":{"volume":"ACD|D"},"release":1,"vibrato":{"cents":8,"hz":6,"from":10},"labels":{"settings":{"volume":"=","fade":1,"vibrato":"="}}},
    // buzz to 73, Lite above, Lite level back to the design's: -24.1 to -24.1 dB (-28.6 at the family's level)
    outrunLead: {"volume":"F","buzz":{"shape":8,"tone":true,"ratio":2},"glide":4,"vibrato":{"cents":20,"hz":6,"from":20},"lite":{"volume":"FEDD|D","fade":2,"glide":4,"vibrato":{"cents":20,"hz":6,"from":20}},"ranges":[{"from":74,"sound":{"volume":"FEDD|D","fade":2,"glide":4,"vibrato":{"cents":20,"hz":6,"from":20}}}]},
    // buzz to 48, Lite above, Lite level back to the design's: -24.0 to -24.0 dB (-28.5 at the family's level)
    darkLead: {"lanes":{"volume":"F","buzz":["Atr","At"],"pitch":["-100c","-75c","-50c","-25c",0]},"vibrato":{"cents":15,"hz":4.5,"from":16},"buzz":{"shape":10,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FEDD|D","pitch":["-100c","-75c","-50c","-25c",0]},"release":2,"vibrato":{"cents":15,"hz":4.5,"from":16}},"ranges":[{"from":49,"sound":"lite"}],"labels":{"settings":{"volume":"F","buzz":"=","slide":"=","vibrato":"=","lite":{"volume":"=","fade":2,"slide":"=","vibrato":"="},"ranges":[{"from":49,"sound":"lite"}]}}},
    // the buzz cut at the end, buzz to 61, Lite above, Lite level and main line back to the design's: -22.4 to -22.4 dB (-29.0 at the family's level)
    tranceLead: {"lanes":{"volume":"F","buzz":["8tr","8t"]},"vibrato":{"cents":15,"hz":5,"from":24},"buzz":{"shape":8,"toneDetune":1,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FEE|E","pitch":[0,12,0,12,0]},"release":1},"ranges":[{"from":62,"sound":"lite"}],"labels":{"settings":{"volume":"F","buzz":"=","vibrato":"=","lite":{"volume":"=","arp":{"steps":[0,12],"speed":1,"frames":4},"fade":1},"ranges":[{"from":62,"sound":"lite"}]}}},
    // the buzz cut at the end, buzz to 61, Lite above, Lite level and main line back to the design's: -22.4 to -22.4 dB (-29.0 at the family's level)
    trumpet: {"lanes":{"volume":"F","buzz":["-","8tr","8t"],"pitch":["-30c","-15c",0]},"vibrato":{"cents":15,"hz":5.5,"from":16},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":"DFFE|E","pitch":["-30c","-15c",0]},"release":1,"vibrato":{"cents":15,"hz":5.5,"from":16}},"ranges":[{"from":62,"sound":"lite"}],"labels":{"settings":{"volume":"F","buzz":"=","slide":"=","vibrato":"=","lite":{"volume":"=","slide":"=","vibrato":"=","fade":1},"ranges":[{"from":62,"sound":"lite"}]}}},
    // hiss out, the buzz cut at the end, buzz to 61, Lite above, Lite level and main line back to the design's: -22.6 to -22.6 dB (-29.3 at the family's level)
    saxophone: {"lanes":{"volume":"F","buzz":["Ctr","Ct"],"pitch":["-40c","-20c",0]},"vibrato":{"cents":20,"hz":5,"from":14},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"8BDEE|E","pitch":["-40c","-20c",0]},"release":1,"vibrato":{"cents":20,"hz":5,"from":14}},"ranges":[{"from":62,"sound":"lite"}],"labels":{"settings":{"volume":"F","buzz":"=","slide":"=","vibrato":"=","lite":{"volume":"=","slide":"=","vibrato":"=","fade":1},"ranges":[{"from":62,"sound":"lite"}]}}},
    // the buzz cut at the end, buzz to 61, Lite above, Lite level and main line back to the design's: -24.7 to -24.7 dB (-29.3 at the family's level)
    harmonica: {"lanes":{"volume":"F","buzz":["Atr","At"],"pitch":["-60c","-45c","-30c","-15c",0]},"vibrato":{"cents":20,"hz":5,"from":12},"buzz":{"shape":10,"outOfTuneLite":true},"lite":{"lanes":{"volume":"9CD|D","pitch":["-60c","-45c","-30c","-15c",0]},"release":1,"vibrato":{"cents":20,"hz":5,"from":12}},"ranges":[{"from":62,"sound":"lite"}],"labels":{"settings":{"volume":"F","buzz":"=","slide":"=","vibrato":"=","lite":{"volume":"=","slide":"=","vibrato":"=","fade":1},"ranges":[{"from":62,"sound":"lite"}]}}},
    // hiss out, release faded, level back to the design's: -24.7 to -24.2 dB (-28.7 at the family's level)
    rockOrgan: {"lanes":{"volume":"FDD|D","pitch":["|",0,12]},"release":1,"vibrato":{"cents":10,"hz":6.5,"from":0},"labels":{"settings":{"volume":"=","arp":"=","vibrato":"=","fade":1}}},
    // hiss out: -30.2 to -28.8 dB
    piano: {"lanes":{"volume":"FEDCBA998877766655544433"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}},
    // the buzz cut at the end, buzz to 40, Lite above, Lite level and main line back to the design's: -23.6 to -23.6 dB (-28.1 at the family's level)
    overdrivenGuitar: {"lanes":{"volume":"F","buzz":["8tr","8t"]},"vibrato":{"cents":15,"hz":5.5,"from":15},"buzz":{"shape":8,"detune":1,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FFEEDD|D"},"release":1,"vibrato":{"cents":15,"hz":5.5,"from":15}},"ranges":[{"from":41,"sound":"lite"}],"labels":{"settings":{"volume":"F","buzz":"=","vibrato":"=","lite":{"volume":"=","vibrato":"=","fade":1},"ranges":[{"from":41,"sound":"lite"}]}}},
    // hiss out: -34.7 to -31.2 dB
    pizzicatoStrings: {"lanes":{"volume":"FC9642"},"labels":{"settings":{"volume":"="}}},
    // the buzz cut at the end, buzz to 61, Lite above, Lite level and main line back to the design's: -24.6 to -24.6 dB (-26.8 at the family's level)
    accordion: {"lanes":{"volume":"F","buzz":["Ctr","Ct"]},"vibrato":{"cents":6,"hz":6,"from":0},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"BDD|D","pitch":["|",0,12]},"release":1},"ranges":[{"from":62,"sound":"lite"}],"labels":{"settings":{"volume":"F","buzz":"=","vibrato":"=","lite":{"volume":"=","arp":"=","fade":1},"ranges":[{"from":62,"sound":"lite"}]}}},
    // level +1: -29.3 to -26.8 dB
    neonPad: {"lanes":{"volume":"468ACC|C","pitch":["|",0,0,7,7,12,12]},"release":6,"vibrato":{"cents":8,"hz":4,"from":0},"labels":{"settings":{"volume":"=","fade":6,"arp":{"steps":[0,7,12],"speed":2},"vibrato":"=","thicken":{"cents":6}}}},
    // level +2: -31.4 to -26.8 dB
    coldPad: {"lanes":{"volume":"468ACC|C","pitch":["|",0,0,0,3,3,3,7,7,7]},"release":8,"vibrato":{"cents":6,"hz":3,"from":0},"labels":{"settings":{"volume":"=","fade":8,"arp":{"steps":[0,3,7],"speed":3},"vibrato":"="}}},
    // hiss out: -34.5 to -31.1 dB
    arpPluck: {"lanes":{"volume":"FC97|5"},"release":1,"labels":{"settings":{"volume":"=","fade":1}}},
    // hiss out, release faded: -31.3 to -29.5 dB
    chordStab: {"lanes":{"volume":"FEC97","pitch":["|",0,4,7]},"release":1,"labels":{"settings":{"volume":"=","arp":"=","fade":1}}},
    // hiss out: -33.3 to -30.6 dB
    harpsichord: {"lanes":{"volume":"FDB98765432","pitch":[12,0]},"labels":{"settings":{"volume":"=","pitch":"="}}},
    // release faded, level back to the design's: -23.7 to -23.7 dB (-28.0 at the family's level)
    tremoloOrgan: {"lanes":{"volume":"ECEC|EC","pitch":["|",0,12]},"release":1,"labels":{"settings":{"volume":"=","arp":"=","fade":1}}},
    // release faded, buzz never in tune: its Lite alone, level back to the design's: -22.6 to -22.6 dB (-26.9 at the family's level)
    trombone: {"lanes":{"volume":"BDEE|E","pitch":["-100c","-75c","-50c","-25c",0]},"release":1,"labels":{"settings":{"volume":"=","slide":"=","fade":1}}},
    // hiss out: -34.8 to -31.2 dB
    mutedGuitar: {"lanes":{"volume":"FC852"},"labels":{"settings":{"volume":"="}}},
    // hiss out, level back to the design's: -26.4 to -25.9 dB (-30.4 at the family's level)
    bassPicked: {"lanes":{"volume":"FEEDDCCB|B"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}},
    // the buzz cut at the end, buzz to 52, Lite above, Lite level back to the design's: -24.7 to -24.7 dB, its buzz; the Lite at F3 -31.4 to -24.6 dB
    cello: {"lanes":{"volume":"68A","buzz":[[3,"-"],"Cr","C"]},"vibrato":{"cents":15,"hz":5,"from":14},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"68ACD|D"},"release":3,"vibrato":{"cents":15,"hz":5,"from":14}},"ranges":[{"from":53,"sound":"lite"}],"labels":{"settings":{"volume":"=","buzz":"=","vibrato":"=","lite":{"volume":"=","fade":3,"vibrato":"="},"ranges":[{"from":53,"sound":"lite"}]}}},
    // hiss out, level back to the design's: -29.8 to -28.7 dB (-30.8 at the family's level)
    steelGuitar: {"lanes":{"volume":"FEDCBA99887766554","pitch":[12,0]},"release":3,"labels":{"settings":{"volume":"=","fade":3,"pitch":"="}}},
    // hiss out: -32.7 to -30.4 dB
    uprightBass: {"lanes":{"volume":"FDBA9876|5","pitch":[12,0]},"release":2,"labels":{"settings":{"volume":"=","fade":2,"pitch":"="}}},
    // the buzz cut at the end, buzz to 47, Lite above: -24.7 to -24.7 dB
    octaveBass: {"lanes":{"volume":"F","buzz":["8r","8"],"pitch":["|",[12,0],[12,12]]},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FEC9|8","pitch":["|",[12,0],[12,12]]},"release":1},"ranges":[{"from":48,"sound":"lite"}],"labels":{"settings":{"volume":"F","buzz":"=","arp":{"steps":[0,12],"speed":12},"lite":{"volume":"=","fade":1,"arp":{"steps":[0,12],"speed":12}},"ranges":[{"from":48,"sound":"lite"}]}}},
    // hiss out, level back to the design's: -29.9 to -28.9 dB (-30.9 at the family's level)
    slapBass: {"lanes":{"volume":"FFC97|5","pitch":[12,0]},"release":1,"labels":{"settings":{"volume":"=","fade":1,"pitch":"="}}},
    // The Drone and the Space drone play their triangle design, the release
    // cut (D0k's ruling, 8 December 2026; on the saw for a while that day).
    // release faded, level +3: -37.4 to -30.4 dB
    transmission: {"lanes":{"volume":"FBFBFB|B","switches":"3","noise":"1"},"release":1,"labels":{"settings":{"volume":"=","noise":"=","fade":1}}},
    // release faded, level back to the design's: -24.6 to -24.6 dB (-29.3 at the family's level)
    alarm: {"lanes":{"volume":"DDDD|D","pitch":["|",[8,0],[8,6]]},"release":1,"labels":{"settings":{"volume":"=","arp":{"steps":[0,6],"speed":8},"fade":1}}},
    // level +1: -30.5 to -28.2 dB
    sweep: {"lanes":{"volume":"ABC(5)B|B","pitch":["-1200c","-1152c","-1104c","-1056c","-1008c","-960c","-912c","-864c","-816c","-768c","-720c","-672c","-624c","-576c","-528c","-480c","-432c","-384c","-336c","-288c","-240c","-192c","-144c","-96c","-48c",0]},"release":6,"labels":{"settings":{"volume":"=","fade":6,"slide":"="}}}
  };
  Object.keys(TUNED).forEach(function (id) {
    var e = entryOf(TUNED[id]);
    sounds[id].design = sounds[id].sound;
    sounds[id].sound = e.sound;
    sounds[id].form = e.form;
  });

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
  // A sound's own settings before its level step (`unlevelled`): the step
  // undone, but for what the file keeps because undoing it does not give it
  // (a level held at 1 or 15 by the step): the volume texts it writes.
  function unlevelledOf(form, level) {
    var u = shiftLevel(form.labels.settings, -level);
    var kept = form.labels.unlevelled || {};
    Object.keys(kept).forEach(function (k) {
      if (k === 'lite') Object.assign(u.lite, kept.lite);
      else u[k] = kept[k];
    });
    return u;
  }
  var chip = (presets.chipLibrary || []).map(function (row) {
    var f = { id: row[0], sounds: [] };
    f.groups = row[1].map(function (g) {
      return { id: g[0], sounds: g[1].map(function (s) {
        var form = App.core.soundForm.read(s[4]);
        var level = s[5] || 0;
        if (level) form.labels.unlevelled = unlevelledOf(form, level);
        sounds[s[0]] = { id: s[0], name: s[1], family: row[0], range: [s[2], s[3]], sound: form.labels.settings, form: form, level: level, unlevelled: form.labels.unlevelled || form.labels.settings };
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
