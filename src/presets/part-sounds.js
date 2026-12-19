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
// optional vibrato and noise on some frames of each note. A kit drum is
// stored in the same form at the same clock (its levels, its tone and
// noise switches, its pitch as a fixed period with the pitch in Hz kept as
// its label, its noise period), and read as it was made, a frame each with
// a level, a pitch in Hz (null: no tone) and a noise period (null: none)
// (core.soundForm.drumView); with the planner's role for it (who keeps the noise and the
// channel when two drums meet: planner-rules.md 2). Drums are named by what
// they are (kick, snare, hat...), the same in every kit, so Change kit keeps
// the rhythm. Loaded at start-up: the Write stage plays these from the
// first click, and a saved song may use any kit.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var presets = App.presets = App.presets || {};

  // A kit drum: its id, name and planner role, and its sound in the one
  // sound form at the 128K's clock, as written (core.soundForm.storeDrum;
  // docs/04-file-formats.md, "A kit drum").
  function drum(id, name, role, sound) { return { id: id, name: name, role: role, sound: sound }; }

  // Each kit: its drums in the order of the grid's rows, and `main`, the
  // rows shown before Show more [A: the rows board desktop-19 shows for
  // the Rock kit; for the others, the drums their beats use most].
  var kits = {
    rock: {
      id: 'rock', name: 'Rock kit', main: ['kick', 'snare', 'hat', 'clap', 'crash'],
      drums: [
        // About 180 Hz falling to about 50 Hz over 5 frames, then held; noise 12 on frame 0.
        drum('kick', 'Kick', 'kick', {"lanes":{"volume":"FFDB852","switches":"31","pitch":["616p","848p","1168p","1609p","2217p"],"noise":"C"},"labels":{"hz":[180,130.6763152407859,94.86832980505139,68.872465399843,[3,50]]}}),
        // Tone on frames 0 and 1 only, about 200 Hz falling to 150 Hz; noise 7 throughout.
        drum('snare', 'Snare', 'snare', {"lanes":{"volume":"FEDB97531","switches":"332","pitch":["554p","739p"],"noise":"7"},"labels":{"hz":[200,150]}}),
        drum('hat', 'Hi-hat', 'hat', {"lanes":{"volume":"C61","switches":"2","noise":"1"}}),
        // Two quick bursts, then the tail. A snare's role: it stands in for one.
        drum('clap', 'Clap', 'snare', {"lanes":{"volume":"F2F2E963","switches":"2","noise":"5"}}),
        // Noise 2, rising to 4 by the end.
        drum('crash', 'Crash', 'cymbal', {"lanes":{"volume":"FEDDCCBBAA99887766554433221","switches":"2","noise":"2(7)3(13)4"}}),
        drum('openHat', 'Open hi-hat', 'hat', {"lanes":{"volume":"CBA98765432","switches":"2","noise":"1"}}),
        // The high tone (about 5 kHz) gives the "ping".
        drum('ride', 'Ride', 'cymbal', {"lanes":{"volume":"D975432","switches":"3","pitch":["22p"],"noise":"1"},"labels":{"hz":[[7,5000]]}}),
        drum('highTom', 'High tom', 'tom', {"lanes":{"volume":"FEDB9753","switches":"31","pitch":["504p","532p","562p","594p","627p","662p","700p","739p"],"noise":"A"},"labels":{"hz":[220,208.28646493739674,197.19659761871546,186.69719188947505,176.75680960180716,167.3456864798769,158.43564299734305,150]}}),
        drum('lowTom', 'Low tom', 'tom', {"lanes":{"volume":"FEDCA8642","switches":"31","pitch":["792p","837p","884p","934p","987p","1043p","1103p","1165p","1232p"],"noise":"E"},"labels":{"hz":[140,132.47756741629036,125.35932763241256,118.62356269774118,112.24972160321825,106.21835757964406,100.51106876503523,95.11044206002396,90]}}),
        // Tone and noise on frame 0, tone on frame 1, about 800 Hz.
        drum('rim', 'Rim shot', 'snare', {"lanes":{"volume":"F8","switches":"31","pitch":["139p"],"noise":"3"},"labels":{"hz":[800,800]}})
      ]
    },
    chip: {
      id: 'chip', name: 'Chip kit', main: ['kick', 'snare', 'hat', 'clap', 'crash'],
      // The Buzz kick needs the chip's one buzz, which a drum cannot have
      // yet (planner-rules.md 2): it comes with the first buzz sound.
      drums: [
        drum('kick', 'Chip kick', 'kick', {"lanes":{"volume":"FFDA74","switches":"31","pitch":["504p","749p","1114p","1656p","2463p"],"noise":"A"},"labels":{"hz":[220,147.9517611126871,99.498743710662,66.91370163860157,45,45]}}),
        drum('snare', 'Chip snare', 'snare', {"lanes":{"volume":"FEC97531","switches":"332","pitch":["443p"],"noise":"6"},"labels":{"hz":[250,250]}}),
        drum('hat', 'Closed hat', 'hat', {"lanes":{"volume":"C62","switches":"2","noise":"1"}}),
        drum('clap', 'Clap', 'snare', {"lanes":{"volume":"F3F3E964","switches":"2","noise":"5"}}),
        drum('crash', 'Crash', 'cymbal', {"lanes":{"volume":"FEDDCCBBAA9988776655443322","switches":"2","noise":"2(5)3(8)4(8)5"}}),
        drum('openHat', 'Open hat', 'hat', {"lanes":{"volume":"DBA9876543","switches":"2","noise":"1"}}),
        drum('noiseSnare', 'Noise snare', 'snare', {"lanes":{"volume":"FDB97531","switches":"2","noise":"45566778"}}),
        drum('highTom', 'High tom', 'tom', {"lanes":{"volume":"FDB97531","switches":"31","pitch":["369p","397p","428p","460p","495p","532p","572p","616p"],"noise":"8"},"labels":{"hz":[300,278.88719624963437,259.26022743994025,241.01452643255823,224.05288510736517,208.28493646411513,193.62667317170101,180]}}),
        drum('lowTom', 'Low tom', 'tom', {"lanes":{"volume":"FDCA8642","switches":"31","pitch":["693p","752p","817p","886p","962p","1045p","1134p","1232p"],"noise":"C"},"labels":{"hz":[160,147.37479051143885,135.74580548931553,125.03443529246503,115.16827317464431,106.08062582923354,97.71006255566014,90]}}),
        // Rises two octaves over 5 frames [A: from 150 Hz; the design gives the rise only].
        drum('zapTom', 'Zap tom', 'tom', {"lanes":{"volume":"FEC963","pitch":["739p","560p","424p","322p","244p","185p"]},"labels":{"hz":[150,197.92618661593414,261.16516898883725,344.60950649911047,454.71496995311946,600]}})
      ]
    },
    synthwave: {
      id: 'synthwave', name: 'Synthwave kit', main: ['kick', 'snare', 'clap', 'hat', 'openHat'],
      drums: [
        drum('kick', 'Electro kick', 'kick', {"lanes":{"volume":"FFEC963","switches":"31","pitch":["616p","813p","1072p","1415p","1867p","2463p"],"noise":"C"},"labels":{"hz":[180,136.41449098593583,103.38285194973314,78.34955069665116,59.37785598478024,45,45]}}),
        // Eleven frames near full, then silence: the gated tail.
        drum('snare', 'Gated snare', 'snare', {"lanes":{"volume":"FE(10)","switches":"332","pitch":["504p"],"noise":"5"},"labels":{"hz":[220,220]}}),
        drum('clap', 'Gated clap', 'snare', {"lanes":{"volume":"F3FE(7)","switches":"2","noise":"4"}}),
        drum('hat', 'Sixteenth hat', 'hat', {"lanes":{"volume":"A4","switches":"2","noise":"1"}}),
        drum('openHat', 'Open hat', 'hat', {"lanes":{"volume":"CBA987","switches":"2","noise":"1"}}),
        // Falls an octave over 10 frames [A: from 200 Hz; the design gives the fall only].
        drum('highTom', 'Synth tom', 'tom', {"lanes":{"volume":"FEEDDCCBA98","pitch":["554p","594p","637p","682p","731p","784p","840p","900p","965p","1034p","1108p"]},"labels":{"hz":[200,186.60659830736148,174.11011265922482,162.4504792712471,151.5716566510398,141.4213562373095,131.9507910772894,123.11444133449163,114.86983549970348,107.17734625362931,100]}}),
        drum('riser', 'Riser', 'cymbal', {"lanes":{"volume":"1234566789ABCDEF","switches":"2","noise":"KJIGFEDCA9876432"}})
      ]
    },
    darkwave: {
      id: 'darkwave', name: 'Darkwave kit', main: ['kick', 'snare', 'ride', 'metal'],
      // The Reverse swell needs the chip's one buzz: it comes with the first buzz sound.
      drums: [
        drum('kick', 'Heavy kick', 'kick', {"lanes":{"volume":"FFEDB975","switches":"31","pitch":["792p","976p","1202p","1481p","1825p","2249p","2771p"],"noise":"E"},"labels":{"hz":[140,113.61875557214861,92.20872584116893,74.83314773547883,60.731779437513254,49.28763716694613,40,40]}}),
        drum('snare', 'Cold snare', 'snare', {"lanes":{"volume":"FD(7)","switches":"32","pitch":["616p"],"noise":"7"},"labels":{"hz":[180]}}),
        drum('ride', 'Ride', 'cymbal', {"lanes":{"volume":"C987654","switches":"3","pitch":["22p"],"noise":"1"},"labels":{"hz":[[7,5000]]}}),
        // Tone near 3 kHz with hiss: clanging, industrial.
        drum('metal', 'Metallic hit', 'tom', {"lanes":{"volume":"FC964","switches":"3","pitch":["37p"],"noise":"2"},"labels":{"hz":[[5,3000]]}})
      ]
    },
    // The kits the more styles use (presets/real-instruments.md 4.2 and 4.3,
    // presets/more-styles.md 2.1 and 2.2). Each drum has the id of the drum
    // it stands for in a beat (kick, snare, hat...), so a beat plays on any
    // kit; a role the kit has no drum for plays as its nearest.
    orchestra: {
      id: 'orchestra', name: 'Orchestra percussion', main: ['kick', 'snare', 'hat', 'crash', 'lowTom'],
      drums: [
        drum('kick', 'Concert bass drum', 'kick', {"lanes":{"volume":"FEDCBA8642","switches":"31","pitch":["1583p","1673p","1768p","1869p","1975p","2087p","2205p","2331p","2463p"],"noise":"P"},"labels":{"hz":[70,66.23878370814518,62.67966381620628,59.31178134887059,56.124860801609124,53.10917878982203,50.25553438251762,47.55522103001198,45,45]}}),
        // Tone on frame 0 only; the second peak is the snare wires.
        drum('snare', 'Orchestral snare', 'snare', {"lanes":{"volume":"FDB9B97531","switches":"32","pitch":["504p"],"noise":"5"},"labels":{"hz":[220]}}),
        drum('hat', 'Tambourine', 'hat', {"lanes":{"volume":"E5C4","switches":"2","noise":"2"}}),
        drum('ride', 'Triangle', 'cymbal', {"lanes":{"volume":"E98877665544332211","pitch":["25p"]},"labels":{"hz":[[18,4400]]}}),
        drum('crash', 'Cymbal clash', 'cymbal', {"lanes":{"volume":"FFEEDDCCBBAA9988776655443322","switches":"2","noise":"3"}}),
        // Starts two semitones high and settles over three frames.
        drum('lowTom', 'Timpani', 'tom', {"lanes":{"volume":"FFEDCBA98765432","switches":"331","pitch":["901p","935p","971p","1008p"],"noise":"K"},"labels":{"hz":[123,118.50435277500361,114.17302135465452,[12,110]]}}),
        drum('rim', 'Wood block', 'snare', {"lanes":{"volume":"F71","pitch":["92p"]},"labels":{"hz":[[3,1200]]}}),
        drum('metal', 'Gong', 'tom', {"lanes":{"volume":"8ACDEEDDCCBBAA998877665544332211","switches":"3","pitch":["1218p","1219p","1220p",[2,"1221p"],"1222p","1223p","1224p","1225p",[2,"1226p"],"1227p","1228p","1229p","1230p","1231p","1232p"],"noise":"S"},"labels":{"hz":[91,90.93717575286203,90.87439487809799,90.81165734576464,90.74896312593937,90.68631218872025,90.62370450422601,90.561140042596,90.49861877399013,90.43614066858902,90.37370569659376,90.31131382822609,90.2489650337283,90.18665928336318,90.12439654741411,90.06217679618491,[16,90]]}})
      ]
    },
    hand: {
      id: 'hand', name: 'Hand percussion', main: ['kick', 'snare', 'hat', 'highTom', 'lowTom'],
      drums: [
        drum('kick', 'Bodhran', 'kick', {"lanes":{"volume":"FEC9642","switches":"31","pitch":["1008p","1074p","1144p","1220p","1300p","1385p"],"noise":"G"},"labels":{"hz":[110,103.2124638575859,96.84375177775887,90.86802027449961,85.26102053083794,80,80]}}),
        drum('snare', 'Spoons', 'snare', {"lanes":{"volume":"F3","switches":"3","pitch":["55p"],"noise":"2"},"labels":{"hz":[[2,2000]]}}),
        drum('hat', 'Shaker', 'hat', {"lanes":{"volume":"58B4","switches":"2","noise":"1"}}),
        drum('ride', 'Tambourine', 'cymbal', {"lanes":{"volume":"E5C4","switches":"2","noise":"2"}}),
        drum('clap', 'Claves', 'snare', {"lanes":{"volume":"F71","pitch":["74p"]},"labels":{"hz":[[3,1500]]}}),
        drum('highTom', 'Conga (high)', 'tom', {"lanes":{"volume":"FDA741","pitch":["336p","342p","349p","356p","362p","369p"]},"labels":{"hz":[330,323.7691035896672,317.6558558765353,311.6580354762254,305.77346294743694,300]}}),
        drum('lowTom', 'Conga (low)', 'tom', {"lanes":{"volume":"FDB8531","pitch":["504p","519p","534p","550p","566p","583p"]},"labels":{"hz":[220,213.64309695694868,207.46987671525537,201.4750317578341,195.65340792837847,190,190]}}),
        drum('rim', 'Bongo', 'snare', {"lanes":{"volume":"FB62","pitch":["252p"]},"labels":{"hz":[[4,440]]}}),
        drum('metal', 'Cowbell', 'tom', {"lanes":{"volume":"FDB97531","pitch":["198p"]},"labels":{"hz":[[8,560]]}}),
        drum('noiseSnare', 'Foot stomp', 'tom', {"lanes":{"volume":"FDA63","switches":"31","pitch":["1232p","1393p","1575p","1782p","2015p"],"noise":"M"},"labels":{"hz":[90,79.57425007979421,70.35623639735145,62.20605277506627,55.00000000000001]}})
      ]
    },
    scifi: {
      id: 'scifi', name: 'Sci-fi kit', main: ['kick', 'snare', 'hat', 'crash'],
      drums: [
        drum('kick', 'Pulse kick', 'kick', {"lanes":{"volume":"FFDB97","switches":"31","pitch":["554p","731p","965p","1273p","1680p","2217p"],"noise":"A"},"labels":{"hz":[200,151.5716566510398,114.86983549970348,87.05505632961241,65.9753955386447,50]}}),
        // The tone falls two octaves over three frames: the "pew".
        drum('snare', 'Laser snare', 'snare', {"lanes":{"volume":"FEC9753","switches":"3332","pitch":["126p","252p","504p"],"noise":"5"},"labels":{"hz":[880,440,220]}}),
        drum('hat', 'Blip hat', 'hat', {"lanes":{"volume":"A5","pitch":["28p"]},"labels":{"hz":[[2,4000]]}}),
        drum('crash', 'Airlock', 'cymbal', {"lanes":{"volume":"3579BCDDCB97531","switches":"2","noise":"KJIHFEDCBA97654"}})
      ]
    },
    lofi: {
      id: 'lofi', name: 'Lo-fi kit', main: ['kick', 'snare', 'hat', 'clap', 'crash'],
      // Soft kick and dusty snare; every other role is the Rock kit's
      // (more-styles.md 2.2), added after the kits are made.
      drums: [
        drum('kick', 'Soft kick', 'kick', {"lanes":{"volume":"CB975","pitch":["924p","1150p","1431p","1781p","2217p"]},"labels":{"hz":[120,96.41141027335821,77.45966692414834,62.23329772884783,50]}}),
        drum('snare', 'Dusty snare', 'snare', {"lanes":{"volume":"B97654321","switches":"2","noise":"9"}})
      ]
    }
  };
  ['hat', 'clap', 'crash', 'openHat', 'ride', 'highTom', 'lowTom', 'rim'].forEach(function (id) {
    kits.lofi.drums.push(kits.rock.drums.filter(function (d) { return d.id === id; })[0]);
  });

  // The kits again, each drum re-voiced from the chip library: the library
  // drum named beside it, as the planner plays it at its own note, frame by
  // frame (a level, a pitch in hertz or none, a hiss period or none), stored
  // in the one sound form as every kit drum is. A kit holds no buzz, so only library drums without one are used. The earlier
  // kits above stay, for the songs that name them.
  kits.rockKit = {
    id: 'rockKit', name: 'Rock kit', main: ['kick', 'snare', 'hat', 'clap', 'crash'],
    drums: [
      // kickToneHiss2
      drum('kick', 'Kick', 'kick', {"lanes":{"volume":"DDDCB9","switches":"31","pitch":["534p","712p","1008p","1270p","1510p","1599p"]},"labels":{"hz":[207.6,155.7,110,87.3,73.4,69.3]}}),
      // snareToneHiss1
      drum('snare', 'Snare', 'snare', {"lanes":{"volume":"EDB987","switches":"333232","pitch":["476p","504p",[2,"534p"],"599p"]},"labels":{"hz":[232.9,219.9,207.6,185]}}),
      // hatHiss6
      drum('hat', 'Hi-hat', 'hat', {"lanes":{"volume":"FEC","switches":"2"}}),
      // snareHiss2 (9ABBBB) before: its hiss swelled up (no harsh hiss in our own songs,
      // 8 December 2026); the nearest library drum by measure that falls away.
      // snareHiss3
      drum('clap', 'Clap', 'snare', {"lanes":{"volume":"BBBBAA","switches":"2","noise":"E"}}),
      // hatHiss1 (DBBCCC) before: its hiss swelled up (no harsh hiss in our own songs,
      // 8 December 2026); the nearest library drum by measure that falls away.
      // hatHiss8
      drum('crash', 'Crash', 'cymbal', {"lanes":{"volume":"DDDCCC","switches":"2"}}),
      // hatHiss3
      drum('openHat', 'Open hi-hat', 'hat', {"lanes":{"volume":"FB753","switches":"2"}}),
      // hatBuzz6
      drum('ride', 'Ride', 'cymbal', {"lanes":{"volume":"EDDCCB","switches":"3","pitch":["141p"]},"labels":{"hz":[[6,786.1]]}}),
      // kickToneHiss3
      drum('highTom', 'High tom', 'tom', {"lanes":{"volume":"FEDCA","switches":"31","pitch":["476p","566p","599p","673p","755p"],"noise":"8"},"labels":{"hz":[232.9,195.8,185,164.7,146.8]}}),
      // kickArp6
      drum('lowTom', 'Low tom', 'tom', {"lanes":{"volume":"DDDD","switches":"31","pitch":["755p","951p","1068p","1270p"],"noise":"7"},"labels":{"hz":[146.8,116.5,103.8,87.3]}}),
      // snareToneHiss9
      drum('rim', 'Rim shot', 'snare', {"lanes":{"volume":"F9","switches":"23","pitch":["2015p"]},"labels":{"hz":[55]}})
    ]
  };
  kits.chipKit = {
    id: 'chipKit', name: 'Chip kit', main: ['kick', 'snare', 'hat', 'clap', 'crash'],
    drums: [
      // kickToneHiss4
      drum('kick', 'Chip kick', 'kick', {"lanes":{"volume":"EEDCB7","switches":"31","pitch":["424p","673p","951p","1198p","1425p","1695p"]},"labels":{"hz":[261.4,164.7,116.5,92.5,77.8,65.4]}}),
      // snareBuzz6
      drum('snare', 'Chip snare', 'snare', {"lanes":{"volume":"EDCA87","switches":"332","pitch":["566p"],"noise":"A"},"labels":{"hz":[[2,195.8]]}}),
      // hatHiss6
      drum('hat', 'Closed hat', 'hat', {"lanes":{"volume":"FEC","switches":"2"}}),
      // snareHiss3
      drum('clap', 'Clap', 'snare', {"lanes":{"volume":"BBBBAA","switches":"2","noise":"E"}}),
      // hatArp7
      drum('crash', 'Crash', 'cymbal', {"lanes":{"volume":"CCCCBB","switches":"2"}}),
      // hatHiss3
      drum('openHat', 'Open hat', 'hat', {"lanes":{"volume":"FB753","switches":"2"}}),
      // snareHiss4
      drum('noiseSnare', 'Noise snare', 'snare', {"lanes":{"volume":"CCBBAA","switches":"2","noise":"C"}}),
      // kickArp7
      drum('highTom', 'High tom', 'tom', {"lanes":{"volume":"DDDDCB","switches":"21","pitch":[[2,"224p"],"449p"],"noise":"4"},"labels":{"hz":[494.8,[4,246.9]]}}),
      // kickArp6
      drum('lowTom', 'Low tom', 'tom', {"lanes":{"volume":"DDDD","switches":"31","pitch":["755p","951p","1068p","1270p"],"noise":"7"},"labels":{"hz":[146.8,116.5,103.8,87.3]}}),
      // kickArp1
      drum('zapTom', 'Zap tom', 'tom', {"lanes":{"volume":"DDDD18","pitch":["126p","84p","252p"]},"labels":{"hz":[879.7,1319.5,[4,439.8]]}})
    ]
  };
  kits.synthwaveKit = {
    id: 'synthwaveKit', name: 'Synthwave kit', main: ['kick', 'snare', 'clap', 'hat', 'openHat'],
    drums: [
      // kickToneHiss1
      drum('kick', 'Electro kick', 'kick', {"lanes":{"volume":"EEDCBA","switches":"31","pitch":["599p","712p","1270p","1796p","2015p","2262p"],"noise":"E"},"labels":{"hz":[185,155.7,87.3,61.7,55,49]}}),
      // snareToneHiss4
      drum('snare', 'Gated snare', 'snare', {"lanes":{"volume":"CCCBBB","switches":"3","pitch":["599p","755p","800p","847p"],"noise":"6"},"labels":{"hz":[185,146.8,138.5,[3,130.9]]}}),
      // snareHiss1
      drum('clap', 'Gated clap', 'snare', {"lanes":{"volume":"DCCBBB","switches":"2"}}),
      // hatArp5
      drum('hat', 'Sixteenth hat', 'hat', {"lanes":{"volume":"F9","switches":"2"}}),
      // hatHiss2, re-voiced (no harsh hiss in our own songs, 8 December 2026):
      // the library drum swells up to full (6 7 8 A B F); here the design's
      // falling shape (synthwave-darkwave.md: C B A 9 8 7), its peak at C
      // [A], under the kit's snare.
      drum('openHat', 'Open hat', 'hat', {"lanes":{"volume":"CBA987","switches":"2","noise":"1"}}),
      // kickPlain2
      drum('highTom', 'Synth tom', 'tom', {"lanes":{"volume":"C(6)","pitch":["847p","951p","1131p","1198p","1345p","1510p"]},"labels":{"hz":[130.9,116.5,98,92.5,82.4,73.4]}}),
      // hatToneHiss1
      drum('riser', 'Riser', 'cymbal', {"lanes":{"volume":"DC(5)","switches":"3332","pitch":["566p","712p","847p"]},"labels":{"hz":[195.8,155.7,130.9]}})
    ]
  };
  kits.darkwaveKit = {
    id: 'darkwaveKit', name: 'Darkwave kit', main: ['kick', 'snare', 'ride', 'metal'],
    drums: [
      // kickPlain5
      drum('kick', 'Heavy kick', 'kick', {"lanes":{"volume":"EEDB","pitch":["847p","1599p","2136p","2399p"]},"labels":{"hz":[130.9,69.3,51.9,46.2]}}),
      // snareBuzz2
      drum('snare', 'Cold snare', 'snare', {"lanes":{"volume":"DDDB99","switches":"333232","pitch":["635p","673p",[2,"712p"],"800p"]},"labels":{"hz":[174.5,164.7,155.7,138.5]}}),
      // hatToneHiss6
      drum('ride', 'Ride', 'cymbal', {"lanes":{"volume":"FEDBA9","switches":"3","pitch":["224p"]},"labels":{"hz":[[6,494.8]]}}),
      // kickArp8
      drum('metal', 'Metallic hit', 'tom', {"lanes":{"volume":"ECCB","pitch":["84p","112p","168p","84p"]},"labels":{"hz":[1319.5,989.6,659.7,1319.5]}}),
      // The hat and the crash the kit gained for the Darkwave starter's
      // rigid drum machine (D0k, 9 December 2026; style-palettes.md 3.9):
      // hatHiss6, a short closed hiss falling away, and hatHiss8.
      drum('hat', 'Closed hat', 'hat', {"lanes":{"volume":"FEC","switches":"2"}}),
      drum('crash', 'Crash', 'cymbal', {"lanes":{"volume":"DDDCCC","switches":"2"}})
    ]
  };
  kits.orchestraKit = {
    id: 'orchestraKit', name: 'Orchestra percussion', main: ['kick', 'snare', 'hat', 'crash', 'lowTom'],
    drums: [
      // kickToneHiss7
      drum('kick', 'Concert bass drum', 'kick', {"lanes":{"volume":"FEDDB","switches":"31","pitch":["635p","847p","1425p","2015p","2399p"],"noise":"V"},"labels":{"hz":[174.5,130.9,77.8,55,46.2]}}),
      // snareBuzz5
      drum('snare', 'Orchestral snare', 'snare', {"lanes":{"volume":"D99876","switches":"1332","pitch":["847p","951p","1270p"],"noise":"A"},"labels":{"hz":[130.9,116.5,87.3]}}),
      // hatHiss3
      drum('hat', 'Tambourine', 'hat', {"lanes":{"volume":"FB753","switches":"2"}}),
      // hatArp1
      drum('ride', 'Triangle', 'cymbal', {"lanes":{"volume":"EDCBA9","switches":"3","pitch":["119p","178p"]},"labels":{"hz":[931.4,[5,622.7]]}}),
      // hatBuzz5
      drum('crash', 'Cymbal clash', 'cymbal', {"lanes":{"volume":"FBA987","switches":"2"}}),
      // effectToneHiss5
      drum('lowTom', 'Timpani', 'tom', {"lanes":{"volume":"DDDCCC","switches":"31","pitch":[[2,"800p"],"847p","898p","951p"],"noise":"5"},"labels":{"hz":[[2,138.5],130.9,123.4,[2,116.5]]}}),
      // snareArp7
      drum('rim', 'Wood block', 'snare', {"lanes":{"volume":"DDD","switches":"331","pitch":["47p","71p","141p"]},"labels":{"hz":[2358.2,1561.1,786.1]}}),
      // effectHiss2 (loud is good, D0k, 8 December 2026: put back after a day
      // as effectArp5, chosen for a cap since withdrawn; its hiss falls)
      drum('metal', 'Gong', 'tom', {"lanes":{"volume":"E(6)DDCCBBAA998877665544332211","switches":"2"}})
    ]
  };
  kits.handKit = {
    id: 'handKit', name: 'Hand percussion', main: ['kick', 'snare', 'hat', 'highTom', 'lowTom'],
    drums: [
      // kickPlain8
      drum('kick', 'Bodhran', 'kick', {"lanes":{"volume":"EDC","pitch":["951p","1198p","1425p"]},"labels":{"hz":[116.5,92.5,77.8]}}),
      // hatArp5
      drum('snare', 'Spoons', 'snare', {"lanes":{"volume":"F9","switches":"2"}}),
      // hatArp6 (CDE) before: its hiss swelled up (no harsh hiss in our own songs,
      // 8 December 2026); the nearest library drum by measure that falls away.
      // hatHiss6
      drum('hat', 'Shaker', 'hat', {"lanes":{"volume":"FEC","switches":"2"}}),
      // hatArp4
      drum('ride', 'Tambourine', 'cymbal', {"lanes":{"volume":"FC8","switches":"2"}}),
      // snareArp7
      drum('clap', 'Claves', 'snare', {"lanes":{"volume":"DDD","switches":"331","pitch":["47p","71p","141p"]},"labels":{"hz":[2358.2,1561.1,786.1]}}),
      // kickBuzz7
      drum('highTom', 'Conga (high)', 'tom', {"lanes":{"volume":"EDB","pitch":["847p","1008p","1270p"]},"labels":{"hz":[130.9,110,87.3]}}),
      // kickArp4
      drum('lowTom', 'Conga (low)', 'tom', {"lanes":{"volume":"EDCBA9","pitch":["449p","504p","599p","712p","847p","1008p"]},"labels":{"hz":[246.9,219.9,185,155.7,130.9,110]}}),
      // snareToneHiss9
      drum('rim', 'Bongo', 'snare', {"lanes":{"volume":"F9","switches":"23","pitch":["2015p"]},"labels":{"hz":[55]}}),
      // kickArp2
      drum('metal', 'Cowbell', 'tom', {"lanes":{"volume":"FEDCBA","switches":"331","pitch":["141p","189p","238p","141p","189p","238p"]},"labels":{"hz":[786.1,586.4,465.7,786.1,586.4,465.7]}}),
      // kickBuzz6
      drum('noiseSnare', 'Foot stomp', 'tom', {"lanes":{"volume":"FC6","pitch":[[2,"1270p"],"2015p"]},"labels":{"hz":[[2,87.3],55]}})
    ]
  };
  kits.scifiKit = {
    id: 'scifiKit', name: 'Sci-fi kit', main: ['kick', 'snare', 'hat', 'crash'],
    drums: [
      // kickBuzz4
      drum('kick', 'Pulse kick', 'kick', {"lanes":{"volume":"FFDB96","switches":"31","pitch":["424p","673p","951p","1198p","1425p","1695p"],"noise":"E"},"labels":{"hz":[261.4,164.7,116.5,92.5,77.8,65.4]}}),
      // snareArp5
      drum('snare', 'Laser snare', 'snare', {"lanes":{"volume":"DDCBA8","switches":"3","pitch":["168p","356p","377p","424p","449p","504p"],"noise":"3"},"labels":{"hz":[659.7,311.3,294,261.4,246.9,219.9]}}),
      // hatArp5
      drum('hat', 'Blip hat', 'hat', {"lanes":{"volume":"F9","switches":"2"}}),
      // hatHiss8
      drum('crash', 'Airlock', 'cymbal', {"lanes":{"volume":"DDDCCC","switches":"2"}})
    ]
  };
  kits.lofiKit = {
    id: 'lofiKit', name: 'Lo-fi kit', main: ['kick', 'snare', 'hat', 'clap', 'crash'],
    drums: [
      // kickPlain5
      drum('kick', 'Soft kick', 'kick', {"lanes":{"volume":"EEDB","pitch":["847p","1599p","2136p","2399p"]},"labels":{"hz":[130.9,69.3,51.9,46.2]}}),
      // snareHiss5
      drum('snare', 'Dusty snare', 'snare', {"lanes":{"volume":"CBBAA9","switches":"2","noise":"J"}}),
      // Hiss, no tone (style-palettes.md 4): made as a sound for the gaps,
      // the kit's drum by D0k's ruling (8 December 2026). One frame at level
      // 3 was not heard (his marks, the same day): three frames falling 8,
      // 7, 6 [A: "level 6 to 8", his ruling].
      drum('crackle', 'Vinyl crackle', 'hat', {"lanes":{"volume":"876","switches":"2","noise":"1"}})
    ]
  };
  ['hat', 'clap', 'crash', 'openHat', 'ride', 'highTom', 'lowTom', 'rim'].forEach(function (id) {
    kits.lofiKit.drums.push(kits.rockKit.drums.filter(function (d) { return d.id === id; })[0]);
  });

  // Each kit drum read (core.soundForm.drumView): { id, name, role, sound
  // (as written), form (its lanes), frames (as it was made) }.
  Object.keys(kits).forEach(function (k) {
    kits[k].drums = kits[k].drums.map(function (d) { return App.core.soundForm.drumView(d); });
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
    tune: { id: 'leadPlain3', name: 'Steady lead', form: {"lanes":{"volume":"|B(8)"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}} },
    chords: { id: 'padPlain3', name: 'Clipped slow pad', form: {"lanes":{"volume":"9ABBCCCDDDC(5)BBBAA99998(8)9(8)8(8)9|9"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}} },
    bass: { id: 'bassToneHiss4', name: 'Quick fading bass', form: {"lanes":{"volume":"EEDCCCBAA9988|7","switches":"31"},"release":2,"labels":{"settings":{"volume":"=","noise":"=","fade":2}}} },
    drums: { id: 'rockKit', name: kits.rockKit.name, kit: 'rockKit' }
  };
  // The defaults before the re-voice (Flute, Electric piano, Bass guitar
  // (picked) and the earlier Rock kit): kept only for project files saved
  // before every song held its own copies, which named them by leaving them
  // out (core.keepEarlierSounds). Not shown in the library.
  presets.earlierPartSounds = {
    tune: { id: 'flute', name: 'Flute', form: {"lanes":{"volume":"69BC|C","switches":"31","noise":"1"},"release":2,"vibrato":{"cents":12,"hz":5,"from":14},"labels":{"settings":{"volume":"=","fade":2,"vibrato":"=","noise":"="}}} },
    chords: { id: 'electricPiano', name: 'Electric piano', form: {"lanes":{"volume":"FDCBA9988776|6"},"release":3,"vibrato":{"cents":6,"hz":4,"from":6},"labels":{"settings":{"volume":"=","fade":3,"vibrato":"="}}} },
    bass: { id: 'bassPicked', name: 'Bass guitar', form: {"lanes":{"volume":"FEEDDCCB|B","switches":"31","noise":"6"},"release":2,"labels":{"settings":{"volume":"=","fade":2,"noise":"="}}} },
    drums: { id: 'rock', name: kits.rock.name, kit: 'rock' }
  };
  // Each part sound is stored in the lane form (FMT-032, as the library's,
  // src/presets/sound-library.js), in the written form (core.soundForm.read);
  // until songs store the lane form, a song copies the settings it was made
  // with (`sound`, its labels).
  [presets.partSounds, presets.earlierPartSounds].forEach(function (set) {
    ['tune', 'chords', 'bass'].forEach(function (part) {
      set[part].form = App.core.soundForm.read(set[part].form);
      set[part].sound = set[part].form.labels.settings;
    });
  });
})();
