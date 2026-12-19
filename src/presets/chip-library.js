// SPDX-License-Identifier: CC0-1.0
// The chip library: 184 sounds chosen by ear from sounds the ZX scene's songs
// use (LIC-006: they ship as CC0 1.0 with no source line), each as the app's
// own sound import makes it, in families by kind (Tunes, Basses, Pads, Kick
// drums, Snares, Hi-hats, Effects) and within a family by type (plain,
// arpeggio, buzz, tone and hiss, hiss). Each sound is stored in the one
// sound form, the lane form (FMT-032; docs/02-architecture.md, "The one sound
// form"): the lanes the chip plays at the 128K's clock, the settings the
// import made kept as its labels (`settings`, as it plays, moved by the row's
// level step; `unlevelled`, the import's own, written only where undoing the
// step does not give it), all in the written form (docs/04-file-formats.md,
// "The written sound form"); the row's sixth item is that level step. A sound whose lines
// end without a fade has the standard one (2 frames a step), except the
// drums it would make ring past the next step and the buzz sounds it would
// play on the tone after the buzz: their release is cut, as every buzz
// sound's is (D0k's ruling, 8 December 2026), their Lite keeps the fade. The names are measured
// descriptions of at most three words, the family's last, stand-ins until
// the design side words them; of the 210 picked, near twins (the same short
// name, and not told apart by measure) were taken out, the louder kept, and
// the Medium bright snare by D0k's marks (8 December 2026). The range is
// where the keyboard opens: the family's usual range, taken out to the note
// the sound was played at most; a drum's or an effect's an octave either side
// of it. Loaded on first use, before sound-library.js, which puts these
// families first. This sound data is CC0 1.0: it becomes part of users'
// songs (docs/09-licensing.md).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var presets = App.presets = App.presets || {};

  // [family, [[group, [[id, name, low, high, sound, level step], ...]], ...]]
  presets.chipLibrary = [
    ['lead', [
      ['plain', [
        ['leadPlain1', "Fading lead", 48, 96, {"lanes":{"volume":"DCCBBBCBBAAABAA999A99888988777877666766555655444544333433222322|2"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}}, -2],
        ['leadPlain3', "Steady lead", 48, 96, {"lanes":{"volume":"|B(8)"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}}, -3],
        ['leadPlain6', "Long lead", 38, 96, {"lanes":{"volume":"DDDDCCBBBAA99887766554433221100|0"},"labels":{"settings":{"volume":"="},"unlevelled":{"volume":"EEEEDDCCCBBAA998877665544332100|0"}}}, -1],
        ['leadPlain7', "Full long lead", 48, 96, {"lanes":{"volume":"B(32)|0"},"labels":{"settings":{"volume":"="}}}, 1],
        ['leadPlain9', "Slow fading lead", 48, 96, {"lanes":{"volume":"C(7)B(8)A(8)9(8)8(8)7(8)66|6"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}}, -3]
      ]],
      ['arp', [
        ['leadArp1', "Falling breathy lead", 48, 96, {"lanes":{"volume":"FEDBA9876543210(35)|0","switches":"31(13)0(36)1","pitch":[12,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}],
        ['leadArp2', "Clipped falling lead", 48, 96, {"lanes":{"volume":"DDDCCCCBBBBAAAA9999888877776666555544443333222211|1","pitch":[12,0]},"release":2,"labels":{"settings":{"volume":"=","pitch":"=","fade":2}}}, -1],
        ['leadArp3', "Falling fading lead", 48, 96, {"lanes":{"volume":"C(5)B(5)A(8)9(8)8(8)7(8)6(7)|6","pitch":[19,0]},"release":2,"labels":{"settings":{"volume":"=","pitch":"=","fade":2}}}, -2],
        ['leadArp4', "Falling steady lead", 48, 96, {"lanes":{"volume":"ACB(8)AAAB(6)A(8)999A(6)9(8)88899|9","pitch":[17,0]},"release":2,"labels":{"settings":{"volume":"=","pitch":"=","fade":2}}}, -2],
        ['leadArp6', "Major lead", 48, 96, {"lanes":{"volume":"|B","pitch":["|",0,4,7]},"release":2,"labels":{"settings":{"volume":"=","arp":"=","fade":2}}}, -4],
        ['leadArp7', "Minor lead", 48, 96, {"lanes":{"volume":"|B","pitch":["|",-5,3,7,10,0]},"release":2,"labels":{"settings":{"volume":"=","arp":"=","fade":2}}}, -4],
        ['leadArp8', "Rising lead", 48, 96, {"lanes":{"volume":"FFDBB|A(5)","switches":"231","pitch":[-12,-12,0]},"release":2,"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"=","fade":2}}}],
        ['leadArp9', "Minor breathy lead", 48, 96, {"lanes":{"volume":"D|B","switches":"21","pitch":["|",0,3,7]},"release":2,"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","arp":"=","fade":2}}}],
        ['leadArp10', "Trill lead", 48, 96, {"lanes":{"volume":"DC|B","switches":"331","pitch":["|",0,3,8]},"release":2,"labels":{"settings":{"volume":"=","noise":"=","arp":"=","fade":2}}}]
      ]],
      ['buzz', [
        ['leadBuzz1', "Bending saw lead", 48, 96, {"lanes":{"volume":"DDD|0","switches":"3110(47)1","noise":"4","buzz":[[3,"-"],"Cr","C"],"pitch":[-7,-12,-16,0]},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"DDD|A","switches":"31","noise":"4","pitch":[-7,-12,-16,0]}},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"=","buzz":"=","lite":{"volume":"=","noise":"=","pitch":"="}}}}, -2],
        ['leadBuzz2', "Thud buzz lead", 48, 96, {"lanes":{"volume":"EEA0(46)|0","switches":"3110(47)1","noise":"V","buzz":[[3,"-"],"Er","E"],"pitch":[11,4,0]},"buzz":{"shape":14,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"EEAB(46)|B","switches":"31","noise":"V","pitch":[11,4,0]}},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"=","buzz":"=","lite":{"volume":"=","noise":"=","pitch":"="}}}}, -1],
        ['leadBuzz3', "Clipped round lead", 48, 96, {"lanes":{"volume":"B|00","switches":"20","buzz":["-","Ar","A"]},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"B|BB","switches":"21"}},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","buzz":"=","lite":{"volume":"=","noise":"=","toneOff":"="}}}}, -1],
        ['leadBuzz4', "Round breathy lead", 48, 96, {"lanes":{"volume":"C(8)B(10)A(10)9(10)8(10)7|7","switches":"31","buzz":["Ar","A"]},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"C(8)B(10)A(10)9(10)8(10)7|7","switches":"31"},"release":2},"labels":{"settings":{"volume":"=","noise":"=","buzz":"=","lite":{"volume":"=","noise":"=","fade":2}}}}, -3],
        ['leadBuzz6', "Round lead", 48, 96, {"lanes":{"volume":"CCB|B","buzz":["Ar","A"]},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"CCB|B"},"release":2},"labels":{"settings":{"volume":"=","buzz":"=","lite":{"volume":"=","fade":2}}}}, -2],
        ['leadBuzz7', "Clipped saw lead", 48, 96, {"lanes":{"volume":"C|0","switches":"20","buzz":["-","Cr","C"]},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"C|B","switches":"21"}},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","buzz":"=","lite":{"volume":"=","noise":"=","toneOff":"="}}}}, -1],
        ['leadBuzz8', "Saw breathy lead", 48, 96, {"lanes":{"volume":"B|B","switches":"31","buzz":["-","Cr","C"]},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"B|B","switches":"31"},"release":2},"labels":{"settings":{"volume":"=","noise":"=","buzz":"=","lite":{"volume":"=","noise":"=","fade":2}}}}, -4],
        ['leadBuzz10', "Saw lead", 48, 96, {"lanes":{"volume":"EEDCB0(8)|0","buzz":["8r","8"]},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":"B(13)|B"}},"labels":{"settings":{"volume":"=","buzz":"=","lite":{"volume":"="}}}}, -1]
      ]],
      ['toneHiss', [
        ['leadToneHiss1', "Noisy lead", 48, 96, {"lanes":{"volume":"|CB","switches":"31313131313131313131313131313131313131313131313131","noise":"9","pitch":[4,0]},"release":2,"labels":{"settings":{"volume":"=","noise":"=","pitch":"=","fade":2}}}, -2],
        ['leadToneHiss2', "Thin breathy lead", 48, 96, {"lanes":{"volume":"FDAAA9998887777|0","switches":"31(14)0(35)1"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}, 2],
        ['leadToneHiss3', "Breathy lead", 48, 96, {"lanes":{"volume":"EEEDDCCBBAA9988|0","switches":"31(14)0(35)1","pitch":[[6,1],0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, 1],
        ['leadToneHiss4', "Fading breathy lead", 48, 96, {"lanes":{"volume":"DDDDCCCCBBBBAAAA999988887777666655554444333322221|1","switches":"31"},"release":2,"labels":{"settings":{"volume":"=","noise":"=","fade":2}}}, -1],
        ['leadToneHiss6', "Quick fading lead", 48, 96, {"lanes":{"volume":"EEBB|A(6)","switches":"31","pitch":[1,1,0]},"release":2,"labels":{"settings":{"volume":"=","noise":"=","pitch":"=","fade":2}}}, -1],
        ['leadToneHiss8', "Clipped breathy lead", 48, 96, {"lanes":{"volume":"EDDCCCBBBBAAAA99998(6)7(8)|7","switches":"31"},"release":2,"labels":{"settings":{"volume":"=","noise":"=","fade":2}}}],
        ['leadToneHiss10', "Swelling lead", 48, 96, {"lanes":{"volume":"5877655678889AB(35)|B","switches":"31"},"release":2,"labels":{"settings":{"volume":"=","noise":"=","fade":2}}}, -4]
      ]]
    ]],
    ['bass', [
      ['plain', [
        ['bassPlain1', "Soft bass", 24, 60, {"lanes":{"volume":"A(5)999A(41)|A"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}}, -5],
        ['bassPlain3', "Long bass", 24, 60, {"lanes":{"volume":"DDCCBBAAA99888777666655554444321|0"},"labels":{"settings":{"volume":"="}}}, -2],
        ['bassPlain5', "Slow fading bass", 24, 60, {"lanes":{"volume":"B(11)A(8)9(8)8(8)7(8)6(6)|6"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}}, -1],
        ['bassPlain6', "Steady bass", 24, 60, {"lanes":{"volume":"CBAA|A"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}}, -1],
        ['bassPlain7', "Tiny bass", 24, 60, {"lanes":{"volume":"FDC|0","pitch":[0,4,8,17]},"labels":{"settings":{"volume":"=","pitch":"="}}}],
        ['bassPlain8', "Very long bass", 24, 60, {"lanes":{"volume":"DDCCCBBBAAA9998887776665554443332221(9)0(5)|0"},"labels":{"settings":{"volume":"="},"unlevelled":{"volume":"FFEEEDDDCCCBBBAAA99988877766655544433322211100000|0"}}}, -2]
      ]],
      ['arp', [
        ['bassArp1', "Falling bass", 24, 60, {"lanes":{"volume":"EDCBA9876543210(35)|0","pitch":[12,0]},"labels":{"settings":{"volume":"=","pitch":"="}}}],
        ['bassArp2', "Thud bass", 24, 60, {"lanes":{"volume":"FDB9|9","switches":"3331","noise":"K","pitch":[19,0]},"release":2,"labels":{"settings":{"volume":"=","noise":"=","pitch":"=","fade":2}}}],
        ['bassArp3', "Steady breathy bass", 24, 60, {"lanes":{"volume":"DCB|A(8)","switches":"1331","pitch":[12,19,12,0]},"release":2,"labels":{"settings":{"volume":"=","noise":"=","pitch":"=","fade":2}}}, -2],
        ['bassArp4', "Bending breathy bass", 24, 60, {"lanes":{"volume":"DDB9AAAA999988887776665554443333|0","switches":"1(6)21(25)0(18)1","pitch":[6,2,-1,-3,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -2],
        ['bassArp5', "Bending bright bass", 24, 60, {"lanes":{"volume":"DDCCCBBBAAA9A9888797666585444333|0","switches":"31(5)31(5)31(5)31(5)31(7)0(18)1","pitch":[10,3,-3,[27,0],14,12,10,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -2],
        ['bassArp6', "Wobbly bending bass", 24, 60, {"lanes":{"volume":"EEDDDCCCBBBACA999888777666555444|0","switches":"33322221(5)31(5)31(5)31(5)310(18)1","pitch":[12,9,4,[27,0],14,12,10,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -1],
        ['bassArp7', "Leaping bass", 24, 60, {"lanes":{"volume":"FEDCBA9876543(14)|3(6)","pitch":["|",-12,12,[30,0]]},"release":2,"labels":{"settings":{"volume":"=","arp":"=","fade":2}}}]
      ]],
      ['buzz', [
        ['bassBuzz1', "Falling saw bass", 24, 60, {"lanes":{"volume":"FDC|B","switches":"31","buzz":["-","Cr","C"],"pitch":[19,0]},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"FDC|B","switches":"31","pitch":[19,0]},"release":2},"labels":{"settings":{"volume":"=","noise":"=","pitch":"=","buzz":"=","lite":{"volume":"=","noise":"=","pitch":"=","fade":2}}}}],
        ['bassBuzz2', "Ringing buzz bass", 24, 60, {"lanes":{"volume":"|B(8)","buzz":["Er","E"]},"buzz":{"shape":14,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"|B(8)"},"release":2},"labels":{"settings":{"volume":"=","buzz":"=","lite":{"volume":"=","fade":2}}}}],
        ['bassBuzz4', "Round bass", 24, 60, {"lanes":{"volume":"|0000","buzz":["Ar","A"]},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"|CCCC"}},"labels":{"settings":{"volume":"=","buzz":"=","lite":{"volume":"="}}}}],
        ['bassBuzz6', "Ringing round bass", 24, 60, {"lanes":{"volume":"AEBB|B","switches":"31","buzz":["-","Ar","A"]},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"AEBB|B","switches":"31"},"release":2},"labels":{"settings":{"volume":"=","noise":"=","buzz":"=","lite":{"volume":"=","noise":"=","fade":2}}}}],
        ['bassBuzz7', "Round breathy bass", 24, 60, {"lanes":{"volume":"DDDBB987654321110(33)|0","switches":"31(15)0(34)1","buzz":[[5,"-"],"Ar","A"]},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"DDDBBA(44)|A","switches":"31"}},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","buzz":"=","lite":{"volume":"=","noise":"="}},"unlevelled":{"volume":"FFFDDBA987654321000000000000000000000000000000000|0"}}}, -2],
        ['bassBuzz8', "Saw bass", 24, 60, {"lanes":{"volume":"|1","buzz":["Cr","C"]},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"|1"},"release":2},"labels":{"settings":{"volume":"=","buzz":"=","lite":{"volume":"=","fade":2}}}}, -14]
      ]],
      ['toneHiss', [
        ['bassToneHiss1', "Breathy bass", 24, 60, {"lanes":{"volume":"DDDCCCBBAA9988776655440(10)|0","switches":"31(21)0(28)1"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}, -1],
        ['bassToneHiss2', "Fading bass", 24, 60, {"lanes":{"volume":"CCCCBBBBAAAA999988887777666655554444333322221(5)|1","switches":"31"},"release":2,"labels":{"settings":{"volume":"=","noise":"=","fade":2},"unlevelled":{"volume":"FFFFEEEEDDDDCCCCBBBBAAAA9999888877776666555544443|3"}}}, -3],
        ['bassToneHiss3', "Long bright bass", 24, 60, {"lanes":{"volume":"BCCCBBBAAAA999808877766655544433|0","switches":"21(14)011112111121111210(18)1"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}, -1],
        ['bassToneHiss4', "Quick fading bass", 24, 60, {"lanes":{"volume":"EEDCCCBAA9988|7","switches":"31"},"release":2,"labels":{"settings":{"volume":"=","noise":"=","fade":2}}}, -1],
        ['bassToneHiss5', "Clipped breathy bass", 24, 60, {"lanes":{"volume":"BDDCBBAA98766543|3","switches":"21","noise":"2"},"release":2,"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","fade":2}}}, -1],
        ['bassToneHiss7', "Bright bass", 24, 60, {"lanes":{"volume":"BDAACCAC99BB9B88AA8A77997966886855775744664633553|5","switches":"1111221111221111221111221111221111221111221111221"},"release":2,"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","fade":2}}}]
      ]]
    ]],
    ['pad', [
      ['plain', [
        ['padPlain1', "Bending pad", 36, 84, {"lanes":{"volume":"EEEDDDAAA988DDCBBB888777CCCAAA777666BBBAAA777655A|A","pitch":[[6,0],[6,-3],[6,5],[6,0],[6,-3],[6,5],[6,0],[6,-3],0]},"release":2,"labels":{"settings":{"volume":"=","pitch":"=","fade":2}}}],
        ['padPlain2', "Slow fading pad", 36, 95, {"lanes":{"volume":"BBCCD(7)C(8)B(8)A(8)9(8)8(6)|8"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}}, 1],
        ['padPlain3', "Clipped slow pad", 33, 84, {"lanes":{"volume":"9ABBCCCDDDC(5)BBBAA99998(8)9(8)8(8)9|9"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}}, 1],
        ['padPlain4', "Slow steady pad", 36, 84, {"lanes":{"volume":"AAB(5)CCCDDDCCCBBBBA(8)|A(8)"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}}, -1],
        ['padPlain5', "Steady pad", 36, 84, {"lanes":{"volume":"EDC|B(7)"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}}, -1],
        ['padPlain6', "Ringing steady pad", 36, 84, {"lanes":{"volume":"ABBBB|C(5)"},"release":2,"labels":{"settings":{"volume":"=","fade":2}}}, 8],
        ['padPlain8', "Very long pad", 36, 84, {"lanes":{"volume":"FEEDCCCBBBAAA9998887776665554443332221110(9)|0"},"labels":{"settings":{"volume":"="}}}]
      ]],
      ['arp', [
        ['padArp1', "Breathy pad", 36, 84, {"lanes":{"volume":"DC(11)B(8)A(8)9(8)8(8)7(5)|7","switches":"31","noise":"4","pitch":["|",0,0,4,4,12,12,7,7]},"release":2,"labels":{"settings":{"volume":"=","noise":"=","arp":"=","fade":2}}}, -2],
        ['padArp2', "Steady fifth pad", 36, 84, {"lanes":{"volume":"CCCCBBBBC(41)|C","pitch":["|",12,0,5,0,5,-7,0]},"release":2,"labels":{"settings":{"volume":"=","arp":{"steps":[0,-12,-7,-12,-7,-19,-12],"speed":1},"pitch":[12],"fade":2}}}, -3],
        ['padArp3', "Minor pad", 36, 84, {"lanes":{"volume":"|C(8)","pitch":["|",3,7,12,19,24]},"release":2,"labels":{"settings":{"volume":"=","arp":"=","fade":2}}}, -2],
        ['padArp4', "Pulsing pad", 36, 84, {"lanes":{"volume":"BBAAABBBBCCCC|BBBBC(5)BBBA999AA","pitch":["|",0,3,7,10,12,15,17,15,12,10,7,3]},"release":2,"labels":{"settings":{"volume":"=","arp":"=","fade":2}}}],
        ['padArp5', "Quick fading pad", 36, 84, {"lanes":{"volume":"FEDCBBBAAA99988877776(12)|6(6)","pitch":["|",0,5,8,12]},"release":2,"labels":{"settings":{"volume":"=","arp":"=","fade":2}}}, 1],
        ['padArp6', "Wobbly major pad", 36, 84, {"lanes":{"volume":"C(11)B(12)A(12)9(12)88|8","pitch":["|",0,7,4]},"release":2,"labels":{"settings":{"volume":"=","arp":"=","fade":2}}}, 2],
        ['padArp7', "Slow major pad", 36, 84, {"lanes":{"volume":"9AABBC(44)|C","pitch":["|",0,4,7]},"release":2,"labels":{"settings":{"volume":"=","arp":"=","fade":2}}}, -1],
        ['padArp8', "Low minor pad", 36, 84, {"lanes":{"volume":"|C","pitch":["|",0,7,3]},"release":2,"labels":{"settings":{"volume":"=","arp":"=","fade":2}}}]
      ]],
      ['buzz', [
        ['padBuzz1', "Round pad", 36, 84, {"lanes":{"volume":"AA9999|C","buzz":["Ar","A"]},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"AA9999|C"},"release":2},"labels":{"settings":{"volume":"=","buzz":"=","lite":{"volume":"=","fade":2}}}}, -3],
        ['padBuzz3', "Thud buzz pad", 36, 84, {"lanes":{"volume":"F|0","switches":"30(49)1","noise":"H","buzz":["Ar","A"]},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"C|C","switches":"31","noise":"H"}},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","buzz":"=","lite":{"volume":"=","noise":"="}}}}],
        ['padBuzz4', "Saw pad", 36, 84, {"lanes":{"volume":"234560(7)EFFFF0(7)F(5)0(7)F(5)0(7)F|F","buzz":["Cr","C"]},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"C(49)|C"},"release":2},"labels":{"settings":{"volume":"=","buzz":"=","lite":{"volume":"=","fade":2}}}}]
      ]]
    ]],
    ['kick', [
      ['plain', [
        ['kickPlain1', "Deep drop kick", 36, 60, {"lanes":{"volume":"DDCBBBA(6)9(5)8870(43)|0","pitch":[96,-10,-14,-19,-21,-23,-25,-25,-26,-26,-15,-16,-17,-18,-19,-20,-20,-21,-22,-23,0]},"labels":{"settings":{"volume":"=","pitch":"="}}}, -2],
        ['kickPlain2', "Medium falling kick", 36, 60, {"lanes":{"volume":"C(6)B99|0","pitch":[0,-2,-5,-6,-8,-10,-11,-12,-14,0]},"labels":{"settings":{"volume":"=","pitch":"="}}}, -3],
        ['kickPlain3', "Low falling kick", 48, 72, {"lanes":{"volume":"EDCCBAA98876654|0","pitch":[-11,-16,-18,-20,-21,-23,-23,-24,-24,-25,-26,-28,-29,-30,-31,0]},"labels":{"settings":{"volume":"=","pitch":"="}}}, -1],
        ['kickPlain4', "Low medium kick", 48, 72, {"lanes":{"volume":"DDDC976665|0","pitch":[-8,-20,-16,-18,-21,-23,-24,-25,-27,-28,-29]},"labels":{"settings":{"volume":"=","pitch":"="}}}, -2],
        ['kickPlain5', "Short falling kick", 36, 60, {"lanes":{"volume":"EEDB|0","pitch":[0,-11,-16,-18,0]},"labels":{"settings":{"volume":"=","pitch":"="}}}, -1],
        ['kickPlain6', "Low short kick", 60, 84, {"lanes":{"volume":"EECB|0","pitch":[-23,-29,-32,-38,0]},"labels":{"settings":{"volume":"=","pitch":"="}}}, -1],
        ['kickPlain8', "Tiny kick", 48, 72, {"lanes":{"volume":"EDC|0","pitch":[-14,-18,-21,0]},"labels":{"settings":{"volume":"=","pitch":"="}}}, -1]
      ]],
      ['arp', [
        ['kickArp1', "High medium kick", 57, 81, {"lanes":{"volume":"DDDD188880(40)|0","pitch":[12,19,0]},"labels":{"settings":{"volume":"=","pitch":"="}}}],
        ['kickArp2', "Punchy fifth kick", 60, 84, {"lanes":{"volume":"FEDCBA987654300|0","switches":"331(11)0(37)1","pitch":["|",7,2,-2]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","arp":"="}}}, 2],
        ['kickArp3', "Medium fifth kick", 69, 93, {"lanes":{"volume":"C(5)BA97640(21)|0","pitch":["|",19,[29,0]]},"labels":{"settings":{"volume":"=","arp":"="}}}, 2],
        ['kickArp4', "Trill kick", 48, 72, {"lanes":{"volume":"EDCBA987654|0","pitch":["|",-1,-3,-6,-9,-12,-15,-18,-21,-24,-27,[6,0]]},"labels":{"settings":{"volume":"=","arp":"="}}}, 3],
        ['kickArp5', "Medium breathy kick", 24, 48, {"lanes":{"volume":"DDCBBBA(6)9(5)8870(43)|0","switches":"31(19)0(30)1","pitch":[96,18,16,12,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -2],
        ['kickArp6', "Falling breathy kick", 46, 70, {"lanes":{"volume":"DDDD|0","switches":"31110(46)1","noise":"7","pitch":[-8,-12,-14,-17,-20]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -2],
        ['kickArp7', "High falling kick", 47, 71, {"lanes":{"volume":"DDDDCB0(43)|0","switches":"21(5)0(44)1","noise":"4","pitch":[12,12,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -1],
        ['kickArp8', "Short fifth kick", 64, 88, {"lanes":{"volume":"ECCB0(45)|0","pitch":["|",12,7,0]},"labels":{"settings":{"volume":"=","arp":"="}}}]
      ]],
      ['buzz', [
        ['kickBuzz1', "Round kick", 21, 36, {"lanes":{"volume":"0(6)|0","buzz":["Er","E"],"pitch":[24,12,0]},"buzz":{"shape":14,"endLow":true},"lite":{"lanes":{"volume":"0(6)|0","pitch":[24,12,0]}},"labels":{"settings":{"volume":"=","pitch":"=","buzz":"=","lite":{"volume":"=","pitch":"="}}}}],
        ['kickBuzz2', "Punchy buzz kick", 50, 74, {"lanes":{"volume":"EEDCBBAA974110(36)|0","switches":"31(12)0(37)1","pitch":[-9,-13,-16,-19,-21,-23,-25,-27,-29,-31,-32,-33,-35,-36,-37,-38,-39,-40,-41,-41,-42,-43,-44,-44,-45,-46,-46,-47,-47,-48,-49,-49,-50,-50,-51,-51,[3,-52],-53,-53,[3,-54],-55,-55,[3,-56],-57]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"FFEDCCBBA8521000000000000000000000000000000000000|0"}}}, -1],
        ['kickBuzz3', "Rising buzz kick", 47, 71, {"lanes":{"volume":"11110(6)|0","buzz":[[4,"-"],"Cr","C"],"pitch":[-14,-19,-22,-27,0]},"buzz":{"shape":12},"lite":{"lanes":{"volume":"11110(6)|0","pitch":[-14,-19,-22,-27,0]}},"labels":{"settings":{"volume":"=","pitch":"=","buzz":"=","lite":{"volume":"=","pitch":"="}},"unlevelled":{"volume":"FFDC000000|0","lite":{"volume":"FFDC000000|0"}}}}, -14],
        ['kickBuzz4', "Breathy buzz kick", 48, 72, {"lanes":{"volume":"FFDB96|0","switches":"31(5)0(44)1","noise":"E","pitch":[0,-8,-14,-18,-21,-24,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}],
        ['kickBuzz5', "Short buzz kick", 51, 75, {"lanes":{"volume":"D(5)0(44)|0","pitch":[12,19,0]},"labels":{"settings":{"volume":"=","pitch":"="}}}, -1],
        ['kickBuzz6', "Low buzz kick", 48, 72, {"lanes":{"volume":"FC6|0","pitch":[-19,-19,-27,0]},"labels":{"settings":{"volume":"=","pitch":"="}}}],
        ['kickBuzz7', "Tiny buzz kick", 48, 72, {"lanes":{"volume":"EDB|0","pitch":[-12,-15,-19,0]},"labels":{"settings":{"volume":"=","pitch":"="}}}, -1]
      ]],
      ['toneHiss', [
        ['kickToneHiss1', "Punchy kick", 60, 84, {"lanes":{"volume":"EEDCBA987553|0","switches":"31(11)0(38)1","noise":"E","pitch":[-18,-21,-31,-37,-39,-41,-43,-45,-46,-47,-49,-50,-51]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -1],
        ['kickToneHiss2', "Low breathy kick", 60, 84, {"lanes":{"volume":"DDDCB974|0","switches":"31(7)0(42)1","pitch":[-16,-21,-27,-31,-34,-35,-37,-38,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -2],
        ['kickToneHiss3', "Bending breathy kick", 48, 72, {"lanes":{"volume":"FEDCA|0","switches":"311110(45)1","noise":"8","pitch":[-2,-5,-6,-8,-10,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}],
        ['kickToneHiss4', "Thin short kick", 48, 72, {"lanes":{"volume":"EEDCB7|0","switches":"31(5)0(44)1","pitch":[0,-8,-14,-18,-21,-24,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -1],
        ['kickToneHiss6', "Wobbly falling kick", 48, 72, {"lanes":{"volume":"DDDD0(45)|0","switches":"31110(46)1","pitch":[-8,-11,-18,-21]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -2],
        ['kickToneHiss7', "Thud kick", 48, 72, {"lanes":{"volume":"FEDDB|0","switches":"311110(45)1","noise":"V","pitch":[-7,-12,-21,-27,-30,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}]
      ]]
    ]],
    ['snare', [
      ['arp', [
        ['snareArp1', "Deep drop snare", 60, 84, {"lanes":{"volume":"FDBA98765433221110(7)|0","switches":"3(17)0(33)1","pitch":[20,-10,5,7,10,13,19,[9,93],69,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}],
        ['snareArp2', "Punchy fifth snare", 61, 85, {"lanes":{"volume":"FEDB9540(42)|0","switches":"3(7)0(43)1","pitch":["|",0,0,7,7]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","arp":"="}}}, 3],
        ['snareArp3', "Fifth noisy snare", 60, 84, {"lanes":{"volume":"EDCBA9876543200|0","switches":"3(13)0(37)1","noise":"6","pitch":["|",7,2,-2]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","arp":"="}}}, 1],
        ['snareArp4', "Bending bright snare", 55, 79, {"lanes":{"volume":"DDCCAA88|0","switches":"3(8)0(42)1","pitch":[0,7,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -2],
        ['snareArp5', "Wobbly bending snare", 60, 84, {"lanes":{"volume":"DDCBA8764|0","switches":"3(9)0(41)1","noise":"3","pitch":[4,-9,-10,-12,-13,-15,-16,-18,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -1],
        ['snareArp6', "Falling bright snare", 57, 81, {"lanes":{"volume":"EDCB988753|0","switches":"3(10)0(40)1","noise":"1","pitch":[12,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -1],
        ['snareArp7', "Tiny falling snare", 67, 91, {"lanes":{"volume":"DDD|0","switches":"3310(47)1","pitch":[19,12,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -2],
        ['snareArp8', "Quick fading snare", 58, 82, {"lanes":{"volume":"CCBA9A9765989865487875437676432656532154542114343|1","switches":"313(5)22233332223333222333322233332223333222333321","noise":"8","pitch":[-23,-32,-18,-24,-25,-23,-28,-3,0,-3,-24,-22,-26,-28,0,-3,-3,-21,-25,-26,-25,-3,-3,0,-24,-25,-23,-28,-3,0,-3,-24,-22,-26,-28,0,-3,-3,-21,-25,-26,-25,-3,-3,0,-24,-25,-23,-28,-3]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"EEDCBCB987BABA876A9A97659898654878754376764326565|3"}}}, -2]
      ]],
      ['buzz', [
        ['snareBuzz1', "Rough buzz snare", 48, 72, {"lanes":{"volume":"DCCBBAA99887766554433221(6)0(20)|0","switches":"3(29)0(21)1","noise":"V","pitch":[-5,-8,-11,-14,-16,-18,-20,-21,-23,-24,-25,-27,-28,-29,-30,-31,-31,-32,-33,-34,-35,-35,-36,-37,-37,-38,-38,-39,-39,-40,-40,-41,-41,-42,-42,-43,-43,-44,-44,[3,-45],[3,-46],[3,-47],-48]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"FEEDDCCBBAA99887766554433221100000000000000000000|0"}}}, -2],
        ['snareBuzz2', "Long buzz snare", 38, 62, {"lanes":{"volume":"DDDB999975(14)30(25)|0","switches":"3332323232323232323232320(26)1","pitch":[3,2,1,-1,-1,-2,-2,-4,-3,-5,-5,-7,-7,-8,-8,-10,-10,-11,-11,-13,-13,-14,-15,-16]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -1],
        ['snareBuzz3', "Wobbly buzz snare", 48, 72, {"lanes":{"volume":"CCCB99897767554533231(8)0(21)|0","switches":"33323332333233323332333233320(22)1","noise":"F","pitch":[-1,-8,-8,-10,-6,-9,-8,-11,-7,-9,-8,-11,-8,-10,-9,-12,-9,-11,-10,-12,-9,-11,-10,-13,-10,-12,-11,-13,-11,-12,-12,-14,-11,-13,-12,-15,-12,-14,-13,-15,-12,-14,-13,-16,-13,-15,-14,-16,-14,-15]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"FFFECCBCAA9A8878665644342212000000000000000000000|0"}}}, -3],
        ['snareBuzz4', "Punchy buzz snare", 48, 72, {"lanes":{"volume":"FEB87665444332|0","switches":"3(6)2(8)0(36)1","pitch":[[14,96],0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, 1],
        ['snareBuzz5', "Falling buzz snare", 48, 72, {"lanes":{"volume":"D9987654321110(36)|0","switches":"1332(10)0(37)1","noise":"A","pitch":[-12,-14,-19,-9,-14,-19,-22,-25,-27,-30,-31,-33,-35,-36,-38,-39,-40,-41,-42,-43,-44,-45,-46,-46,-47,-48,-48,-49,-50,-50,-51,-52,-52,-53,-53,-54,-54,-55,-55,[3,-56],-57,-57,[3,-58],-59,-59,-60]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"FBBA987654321000000000000000000000000000000000000|0"}}}, -2],
        ['snareBuzz6', "High buzz snare", 43, 67, {"lanes":{"volume":"EDCA87655544|0","switches":"332(10)0(38)1","noise":"A"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}],
        ['snareBuzz7', "Noisy buzz snare", 48, 72, {"lanes":{"volume":"BCCAAA77441110(14)|0","switches":"2113(10)0(37)1","noise":"5","pitch":[0,-3,-10,0,-8,-10,-14,-15,-18,-19,-21,-22,-24,-25,-27,-27,-29,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"EFFDDDAA7744100000000000000|0"}}}, -3],
        ['snareBuzz8', "Saw snare", 33, 57, {"lanes":{"volume":"FC987665505(5)|0","switches":"2(9)01(5)0(35)1","noise":"6","buzz":[[10,"-"],"Cr","C"]},"buzz":{"shape":12},"lite":{"lanes":{"volume":"FC987665505(5)|0","switches":"2(9)01(5)0(35)1","noise":"6"}},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","buzz":"=","lite":{"volume":"=","noise":"=","toneOff":"="}}}}, 4]
      ]],
      ['toneHiss', [
        ['snareToneHiss1', "Long falling snare", 48, 72, {"lanes":{"volume":"EDB987(6)8(6)76543310(25)|0","switches":"3332323232323232323232320(26)1","pitch":[-2,-3,-4,-7,-6,-8,-8,-10,-10,-11,-11,-14,-14,-15,-15,-17,-18,-19,-19,-21,-21,-23,-23,-25]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -1],
        ['snareToneHiss3', "Medium wobbly snare", 60, 84, {"lanes":{"volume":"ECBAA9999887766|0","switches":"3(6)2(9)0(35)1","noise":"9","pitch":[-18,-21,-8,-18,-14,-21,-18,-24,-21,-27,-24,-29,-27,-31,-29,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -1],
        ['snareToneHiss4', "Bending noisy snare", 48, 72, {"lanes":{"volume":"CCCBBBAA99887777665432|0","switches":"3(13)2(9)0(28)1","noise":"6","pitch":[-6,-10,-11,[3,-12],-13,-13,-14,-14,-15,-15,-16,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -2],
        ['snareToneHiss5', "Falling noisy snare", 48, 72, {"lanes":{"volume":"EDCBA987543211|0","switches":"3(6)2(8)0(36)1","noise":"7","pitch":[0,-2,-3,-5,-6,-8,-9,-10,-11,-12,-13,-14,-15,-15,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"FEDCBA98654321|0"}}}, -1],
        ['snareToneHiss6', "Short bright snare", 54, 78, {"lanes":{"volume":"FECBA90(9)|0","switches":"3(6)0(44)1","pitch":[-6,-11,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, 1],
        ['snareToneHiss7', "Short noisy snare", 48, 72, {"lanes":{"volume":"CCCBA9|0","switches":"3133330(44)1","noise":"7","pitch":[-2,-4,-5,-7,-8,-9,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, -3],
        ['snareToneHiss8', "Short breathy snare", 72, 96, {"lanes":{"volume":"EDCBA9|0","switches":"3331110(44)1"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}, -1],
        ['snareToneHiss9', "Tiny snare", 21, 36, {"lanes":{"volume":"F90(30)|0","switches":"230(48)1"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}, 3]
      ]],
      ['hiss', [
        ['snareHiss1', "Long bright snare", 26, 50, {"lanes":{"volume":"DCCBBBBAAAA9(6)8(8)0(38)|0","switches":"2(25)0"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}],
        ['snareHiss2', "Slow fading snare", 21, 38, {"lanes":{"volume":"9ABBBB98640(22)|0(5)","switches":"2(10)0","noise":"V"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}, 1],
        ['snareHiss3', "Medium noisy snare", 48, 72, {"lanes":{"volume":"BBBBAA998877665432110(12)|0","switches":"2(20)0","noise":"E"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="},"unlevelled":{"volume":"FFFFEEDDCCBBAA987642000000000000|0"}}}, -4],
        ['snareHiss4', "Short medium snare", 38, 62, {"lanes":{"volume":"CCBBAA997631|0","switches":"2(12)0","noise":"C"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="},"unlevelled":{"volume":"FFEEDDCCA962|0"}}}, -3],
        ['snareHiss5', "Medium rough snare", 31, 55, {"lanes":{"volume":"CBBAA9988776655440(15)|0","switches":"2(17)0","noise":"J"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}, -3]
      ]]
    ]],
    ['hat', [
      ['arp', [
        ['hatArp1', "High bending hat", 63, 87, {"lanes":{"volume":"EDCBA98765432110(34)|0","switches":"3(15)0(35)1","pitch":[7,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"FEDCBA9876543210000000000000000000000000000000000|0"}}}, -1],
        ['hatArp2', "Medium leaping hat", 60, 84, {"lanes":{"volume":"EDCCBAA9887665443221110(27)|0","switches":"3(22)0(28)1","pitch":[0,12,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"FEDDCBBA99877655433211000000000000000000000000000|0"}}}, -1],
        ['hatArp3', "Minor hat", 57, 81, {"lanes":{"volume":"DDDDA987654321110(33)|0","switches":"3(16)0(34)1","pitch":["|",0,3,-5,0,3,7]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","arp":"="},"unlevelled":{"volume":"FFFFCBA987654321000000000000000000000000000000000|0"}}}, -2],
        ['hatArp4', "Tiny bending hat", 48, 72, {"lanes":{"volume":"FC80(29)|0","switches":"2220","pitch":[0,-2,-4,-6,-8,-10,-12,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, 5],
        ['hatArp5', "Major hat", 48, 72, {"lanes":{"volume":"F9|0","switches":"220","pitch":["|",4,7,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","arp":"="}}}, 2],
        ['hatArp6', "Rising breathy hat", 69, 93, {"lanes":{"volume":"CDE|0","switches":"2220","pitch":[-12,-12,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}],
        ['hatArp7', "Very long hat", 68, 92, {"lanes":{"volume":"CCCCB(5)A(5)9(5)8(5)7(6)6(5)5(6)4(5)333322221(9)|0","switches":"2(15)3(48)1","pitch":[0,19,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"FFFFEEEEEDDDDDCCCCCBBBBBAAAAAA999998888887777766665555444333221|0"}}}, -3],
        ['hatArp8', "Leaping hat", 53, 77, {"lanes":{"volume":"DDCCCBBBAAA9998887776665554443332221(9)0(5)|0","switches":"3(44)0(6)1","pitch":[0,12,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"FFEEEDDDCCCBBBAAA99988877766655544433322211100000|0"}}}, -2]
      ]],
      ['buzz', [
        ['hatBuzz1', "Long buzz hat", 48, 72, {"lanes":{"volume":"FFEDB99A8897786675564453342231120010(14)|0","switches":"313332232232232232232232232232230030(15)1","pitch":[96]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}],
        ['hatBuzz2', "High buzz hat", 48, 72, {"lanes":{"volume":"DDDAA99887766554433221(6)0(22)|0","switches":"313(25)0(23)1","pitch":[-4,-7,-12,-13,-13,-14,-14,-15,-15,-16,-16,-17,-17,-18,-18,-19,-19,-20,-20,-21,-21,[4,-22],-23,-23,[4,-24],-25,-25,[4,-26],[4,-27],[4,-28],[4,-29],-30]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"FFFCCBBAA9988776655443322110000000000000000000000|0"}}}, -2],
        ['hatBuzz3', "Full buzz hat", 38, 62, {"lanes":{"volume":"DDCCBBAA9988776655443322110(23)|0","switches":"3(26)0(24)1","pitch":[-1,-1,-3,-3,-4,-5,-6,-7,-8,-8,-9,-9,-10,-11,-11,-12,-13,-13,-14,-14,[3,-15],-16,-16,[3,-17],-18,-18,[3,-19],[3,-20],[3,-21],[3,-22],[4,-23],[3,-24],-25]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}],
        ['hatBuzz4', "Falling buzz hat", 52, 76, {"lanes":{"volume":"CCB87766554433221(8)0(25)|0","switches":"3113(21)0(26)1","noise":"3","pitch":[-10,-18,-24,-6,-6,-11,-11,-15,-15,-18,-18,-20,-20,-23,-23,-25,-25,-26,-26,-28,-28,-29,-29,-31,-31,-32,-32,-33,-33,-34,-34,-35,-35,-36,-36,-37,-37,-38,-38,-39,-39,-40,-40,[4,-41],-42,-42,-43]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"FFEBAA9988776655443322110000000000000000000000000|0"}}}, -3],
        ['hatBuzz5', "Thin buzz hat", 48, 72, {"lanes":{"volume":"FBA98765430(39)|0","switches":"2(10)0"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}, 2],
        ['hatBuzz6', "Medium buzz hat", 67, 91, {"lanes":{"volume":"EDDCCBBAA998877665544330(26)|0","switches":"3(23)0(27)1"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}, 2],
        ['hatBuzz7', "Low buzz hat", 55, 79, {"lanes":{"volume":"EDCBBA9876543210(34)|0","switches":"3(15)0(35)1","pitch":[-11,-15,-18,-20,-23,-24,-25,-26,-27,-28,-29,-30,-31,-32,-33,-33,-34,-35,-35,-36,-37,-37,-38,-38,-39,-39,-40,-40,-41,-41,[3,-42],-43,-43,[3,-44],-45,-45,[3,-46],[3,-47],-48]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}]
      ]],
      ['toneHiss', [
        ['hatToneHiss1', "Long rising hat", 53, 77, {"lanes":{"volume":"DC(6)BBBAAAA9876542111|0","switches":"3332(21)0(26)1","pitch":[-10,-14,-17,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"FEEEEEEDDDCCCCBA98764321|0"}}}, -2],
        ['hatToneHiss2', "Bending bright hat", 48, 72, {"lanes":{"volume":"DB975432110(39)|0","switches":"13332(6)0(40)1","pitch":[-5,-6,-8,-9,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"ECA8654321000000000000000000000000000000000000000|0"}}}, -1],
        ['hatToneHiss3', "High punchy hat", 48, 72, {"lanes":{"volume":"FEDCBA987654320(35)|0","switches":"3(14)0(36)1","pitch":[96]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, 1],
        ['hatToneHiss4', "Medium falling hat", 36, 60, {"lanes":{"volume":"FDCBA987654320(36)|0","switches":"32(12)0(37)1","pitch":[14,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}, 1],
        ['hatToneHiss5', "Noisy hat", 48, 72, {"lanes":{"volume":"DCA6453423121111010(31)|0","switches":"1333232323232323030(32)1","noise":"4","pitch":[-4,-8,-11]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"FEC8675645342312010000000000000000000000000000000|0"}}}, -2],
        ['hatToneHiss6', "Punchy hat", 59, 83, {"lanes":{"volume":"FEDBA9876543210(35)|0","switches":"3(14)0(36)1"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}],
        ['hatToneHiss7', "Punchy rising hat", 60, 84, {"lanes":{"volume":"FECA9876543210(36)|0","switches":"3332(10)0(37)1","pitch":[[3,-16],0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}]
      ]],
      ['hiss', [
        ['hatHiss1', "Long hat", 24, 48, {"lanes":{"volume":"DBBC(5)AAA87(5)6(5)4443(5)2211|0","switches":"2(34)0"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}],
        ['hatHiss2', "Swelling hat", 48, 72, {"lanes":{"volume":"678ABFEDCBA98765430(31)|0","switches":"2(18)0","noise":"1"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}, 2],
        ['hatHiss3', "Short hat", 76, 100, {"lanes":{"volume":"FB7530(27)|0","switches":"2(5)0"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}, 2],
        ['hatHiss6', "Tiny hat", 88, 112, {"lanes":{"volume":"FEC|00","switches":"2220"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}, 1],
        ['hatHiss8', "Wobbly hat", 50, 74, {"lanes":{"volume":"DDDCCCBBBBAA99998877776655554433332211110(9)|0","switches":"2(40)0","pitch":[[8,0],-1,[5,0],-1,[5,0],-1,[5,0],-1,[5,0],-1,[5,0],-1,[5,0],-1,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}]
      ]]
    ]],
    ['effect', [
      ['plain', [
        ['effectPlain1', "Quick fading zap", 60, 84, {"lanes":{"volume":"DDDDCBA98765|4","pitch":[-15,-20,-26,-30,-33,-35,-35,-37,-38,-39,-40,-41,-42]},"release":2,"labels":{"settings":{"volume":"=","pitch":"=","fade":2}}}, -2],
        ['effectPlain2', "Ringing falling zap", 60, 84, {"lanes":{"volume":"ECCB(7)AA|AAA","pitch":[-21,-24,-27,-29,-31,-32,-32,-34,-34,-35,-37,-38,-39,-40,-41]},"release":2,"labels":{"settings":{"volume":"=","pitch":"=","fade":2}}}, -1],
        ['effectPlain3', "Falling zap", 48, 72, {"lanes":{"volume":"FDCA9876543210(36)|0","pitch":[-16,-21,-25,-26,-27,-28,-28,-29,-30,-30,-31,-32,-32,-33,-34,-34,-35,-35,-36,-36,-37,-37,[3,-38],-39,-39,[3,-40],-41,-41,[3,-42],[3,-43],[4,-44],[3,-45],[4,-46],-47]},"labels":{"settings":{"volume":"=","pitch":"="}}}],
        ['effectPlain4', "Long wobbly zap", 48, 72, {"lanes":{"volume":"B(27)AA987|0","pitch":[0,96,[5,0],96,[5,0],96,[5,0],96,[5,0],96,[5,0],96,0]},"labels":{"settings":{"volume":"=","pitch":"="}}}, -2],
        ['effectPlain5', "Low long zap", 52, 76, {"lanes":{"volume":"EEDDBBAA998877665544332211110(21)|0","pitch":[-10,-16,-21,-24,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30]},"labels":{"settings":{"volume":"=","pitch":"="},"unlevelled":{"volume":"FFEECCBBAA998877665544332211000000000000000000000|0"}}}, -1],
        ['effectPlain6', "Rising zap", 47, 71, {"lanes":{"volume":"DDBA|A","pitch":[-14,-19,-22,-27,0]},"release":2,"labels":{"settings":{"volume":"=","pitch":"=","fade":2}}}, -2]
      ]],
      ['arp', [
        ['effectArp1', "Bending fading zap", 52, 76, {"lanes":{"volume":"DDDDC(5)BA9(21)|9(7)","pitch":[0,24,0,24,0]},"release":2,"labels":{"settings":{"volume":"=","pitch":"=","fade":2}}}],
        ['effectArp2', "Bending steady zap", 65, 89, {"lanes":{"volume":"B|B","switches":"31","pitch":[-3,24,0]},"release":2,"labels":{"settings":{"volume":"=","noise":"=","pitch":"=","fade":2}}}, -4],
        ['effectArp3', "Deep drop zap", 27, 51, {"lanes":{"volume":"FEEDDBA9876543210(33)|0","switches":"31(15)0(34)1","pitch":[24,12,0]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}],
        ['effectArp4', "Steady fifth zap", 62, 86, {"lanes":{"volume":"DDCBA|A(5)","switches":"31","pitch":["|",12,-5,-12,0,12,0,-12]},"release":2,"labels":{"settings":{"volume":"=","noise":"=","arp":"=","fade":2}}}, -2],
        ['effectArp5', "Fifth bright zap", 57, 81, {"lanes":{"volume":"E(5)CCCDDDDCD(8)BBBCCCCBC(8)AAABBBBABBBB|B","switches":"3","pitch":["|",12,-5,-12,0,12,0,-12]},"release":2,"labels":{"settings":{"volume":"=","noise":"=","arp":"=","fade":2}}}, -1],
        ['effectArp6', "Minor zap", 57, 81, {"lanes":{"volume":"E(5)BBBC(8)D(5)AAAB(8)C(5)999A(8)B|B","switches":"3","pitch":["|",3,7,19,12,0]},"release":2,"labels":{"settings":{"volume":"=","noise":"=","arp":"=","fade":2}}}],
        ['effectArp7', "Fifth breathy zap", 21, 45, {"lanes":{"volume":"EEDCDCBCBABA9A9898787676565454343232121111010(5)|0","switches":"31(41)010(6)1","pitch":["|",12,-5,-12,0,12,0,-12]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","arp":"="},"unlevelled":{"volume":"FFEDEDCDCBCBABA9A98987876765654543432321210100000|0"}}}, -1]
      ]],
      ['buzz', [
        ['effectBuzz1', "Round zap", 21, 38, {"lanes":{"volume":"111|0","buzz":["-","-","Ar","A"],"pitch":[27,20,10,0]},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"111|1","pitch":[27,20,10,0]}},"labels":{"settings":{"volume":"=","pitch":"=","buzz":"=","lite":{"volume":"=","pitch":"="}},"unlevelled":{"lite":{"volume":"FFC|C"}}}}, -14],
        ['effectBuzz2', "High saw zap", 24, 48, {"lanes":{"volume":"CBA|AA","buzz":["8r","8"],"pitch":[24,0]},"buzz":{"shape":8,"outOfTuneLite":true},"lite":{"lanes":{"volume":"CBA|AA","pitch":[24,0]},"release":2},"labels":{"settings":{"volume":"=","pitch":"=","buzz":"=","lite":{"volume":"=","pitch":"=","fade":2}}}}],
        ['effectBuzz3', "Wobbly buzz zap", 48, 72, {"lanes":{"volume":"DC97|0","buzz":[[4,"-"],"Cr","C"],"pitch":[-10,-15,-17,-19,-96]},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"DC97|A","pitch":[-10,-15,-17,-19,-96]}},"labels":{"settings":{"volume":"=","pitch":"=","buzz":"=","lite":{"volume":"=","pitch":"="}}}}, -2],
        ['effectBuzz4', "Saw zap", 48, 72, {"lanes":{"volume":"DCC0(46)|0","buzz":[[3,"-"],"Cr","C"],"pitch":[-11,-16,-25,-96]},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"DCCA(46)|A","pitch":[-11,-16,-25,-96]}},"labels":{"settings":{"volume":"=","pitch":"=","buzz":"=","lite":{"volume":"=","pitch":"="}}}}, -2],
        ['effectBuzz5', "Falling saw zap", 48, 72, {"lanes":{"volume":"DDDA0(45)|0","switches":"31110(46)1","noise":"7","buzz":[[4,"-"],"Cr","C"],"pitch":[-8,-14,-18,-21]},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"DDDA(46)|A","switches":"31","noise":"7","pitch":[-8,-14,-18,-21]}},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"=","buzz":"=","lite":{"volume":"=","noise":"=","pitch":"="}}}}, -2],
        ['effectBuzz6', "Fifth round zap", 21, 43, {"lanes":{"volume":"BFF|C","switches":"31","buzz":["-","Ar","A"],"pitch":["|",12,-5,-12,0,12,0,-12]},"buzz":{"shape":10,"endLow":true,"outOfTuneLite":true},"lite":{"lanes":{"volume":"BFF|C","switches":"31","pitch":["|",12,-5,-12,0,12,0,-12]},"release":2},"labels":{"settings":{"volume":"=","noise":"=","arp":"=","buzz":"=","lite":{"volume":"=","noise":"=","arp":"=","fade":2}}}}, 2],
        ['effectBuzz7', "Wobbly saw zap", 52, 76, {"lanes":{"volume":"C(11)B(6)A(6)9(6)8(6)7(6)6(6)55|5","buzz":["Cr","C"],"pitch":[0,0,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12]},"buzz":{"shape":12,"outOfTuneLite":true},"lite":{"lanes":{"volume":"C(11)B(6)A(6)9(6)8(6)7(6)6(6)55|5","pitch":[0,0,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12]},"release":2},"labels":{"settings":{"volume":"=","pitch":"=","buzz":"=","lite":{"volume":"=","pitch":"=","fade":2}}}}]
      ]],
      ['toneHiss', [
        ['effectToneHiss1', "Falling steady zap", 48, 72, {"lanes":{"volume":"DDDCC|A","switches":"31","pitch":[-7,-11,-16,-20,-23,-21]},"release":2,"labels":{"settings":{"volume":"=","noise":"=","pitch":"=","fade":2}}}, -2],
        ['effectToneHiss2', "Long breathy zap", 45, 69, {"lanes":{"volume":"EEDDCCBBAA998877665544332211110(19)|0","switches":"31(29)0(20)1","pitch":[-3,-6,-8,-10,-12,-13,-15,-16,-17,-18,-20,-21,-22,-22,-23,-24,-25,-26,-26,-27,-28,-29,-29,-30,-30,-31,-31,-32,-32,-33,-33,-34,-34,-35,-35,-36,-36,[3,-37],[3,-38],[3,-39],[3,-40],-41]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"FFEEDDCCBBAA9988776655443322110000000000000000000|0"}}}, -1],
        ['effectToneHiss4', "High bright zap", 48, 72, {"lanes":{"volume":"FFEEEDDDCCCBBBAAA9998887776665554443332221110(5)|0","switches":"3(44)0(6)1","pitch":[96]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="}}}],
        ['effectToneHiss5', "Falling breathy zap", 38, 62, {"lanes":{"volume":"DDDCCCBBBAAA9998887776665554443332221(9)0000|0","switches":"31(44)0(5)1","noise":"5","pitch":[-1,-1,-2,-3,-4,-4,-5,-6,-6,-7,-7,-8,[3,-9],-10,-11,-11,[3,-12],-13,-13,[3,-14],-15,-15,[3,-16],[3,-17],[3,-18],[4,-19],[4,-20],[3,-21],-22]},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","pitch":"="},"unlevelled":{"volume":"FFFEEEDDDCCCBBBAAA9998887776665554443332221110000|0"}}}, -2],
        ['effectToneHiss6', "Wobbly steady zap", 48, 72, {"lanes":{"volume":"|C(9)BBBC(12)","switches":"313(11)1(5)31(5)313(11)1(5)31(5)31","pitch":[1,-1,-3,20,31,42,52,42,31,20,8,20,19,32,[4,20],14,26,15]},"release":2,"labels":{"settings":{"volume":"=","noise":"=","pitch":"=","fade":2}}}, -3]
      ]],
      ['hiss', [
        ['effectHiss1', "Fading bright zap", 64, 88, {"lanes":{"volume":"F(5)E(5)D(5)C(5)B(5)A(5)9(5)8(5)7(5)6666|6","switches":"2"},"release":2,"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","fade":2}}}, 1],
        ['effectHiss2', "Full zap", 48, 72, {"lanes":{"volume":"|E","switches":"2"},"release":2,"labels":{"settings":{"volume":"=","noise":"=","toneOff":"=","fade":2}}}, -1],
        ['effectHiss4', "Very long zap", 26, 50, {"lanes":{"volume":"FFEEDDCCBBAA99998(5)7(6)6(5)5(5)4(9)3(9)2(8)|0","switches":"2(63)0","noise":"3"},"labels":{"settings":{"volume":"=","noise":"=","toneOff":"="}}}, 1]
      ]]
    ]]
  ];
})();
