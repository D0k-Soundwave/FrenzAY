// SPDX-License-Identifier: CC0-1.0
// The chip library: 184 sounds chosen by ear from sounds the ZX scene's songs
// use (LIC-006: they ship as CC0 1.0 with no source line), each as the app's
// own sound import makes it, in families by kind (Tunes, Basses, Pads, Kick
// drums, Snares, Hi-hats, Effects) and within a family by type (plain,
// arpeggio, buzz, tone and hiss, hiss). Each sound is written as the planner
// plays it (docs/02-architecture.md, "A part's sound"). A sound whose lines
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

  // [family, [[group, [[id, name, low, high, sound], ...]], ...]]
  presets.chipLibrary = [
    ['lead', [
      ['plain', [
        ['leadPlain1', "Fading lead", 48, 96, {"volume":"FEEDDDEDDCCCDCCBBBCBBAAABAA999A99888988777877666766555655444544|4","fade":2}, -2],
        ['leadPlain3', "Steady lead", 48, 96, {"volume":"|EEEEEEEE","fade":2}, -3],
        ['leadPlain6', "Long lead", 38, 96, {"volume":"EEEEDDCCCBBAA998877665544332100|0"}, -1],
        ['leadPlain7', "Full long lead", 48, 96, {"volume":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA|0"}, 1],
        ['leadPlain9', "Slow fading lead", 48, 96, {"volume":"FFFFFFFEEEEEEEEDDDDDDDDCCCCCCCCBBBBBBBBAAAAAAAA99|9","fade":2}, -3]
      ]],
      ['arp', [
        ['leadArp1', "Falling breathy lead", 48, 96, {"volume":"FEDBA98765432100000000000000000000000000000000000|0","noise":{"period":0,"frames":[0]},"toneOff":{"frames":[14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[12,0]}],
        ['leadArp2', "Clipped falling lead", 48, 96, {"volume":"EEEDDDDCCCCBBBBAAAA999988887777666655554444333322|2","pitch":[12,0],"fade":2}, -1],
        ['leadArp3', "Falling fading lead", 48, 96, {"volume":"EEEEEDDDDDCCCCCCCCBBBBBBBBAAAAAAAA999999998888888|8","pitch":[19,0],"fade":2}, -2],
        ['leadArp4', "Falling steady lead", 48, 96, {"volume":"CEDDDDDDDDCCCDDDDDDCCCCCCCCBBBCCCCCCBBBBBBBBAAABB|B","pitch":[17,0],"fade":2}, -2],
        ['leadArp6', "Major lead", 48, 96, {"volume":"|F","arp":{"steps":[0,4,7],"speed":1},"fade":2}, -4],
        ['leadArp7', "Minor lead", 48, 96, {"volume":"|F","arp":{"steps":[-5,3,7,10,0],"speed":1},"fade":2}, -4],
        ['leadArp8', "Rising lead", 48, 96, {"volume":"FFDBB|AAAAA","noise":{"period":0,"frames":[0,1]},"toneOff":{"frames":[0]},"pitch":[-12,-12,0],"fade":2}],
        ['leadArp9', "Minor breathy lead", 48, 96, {"volume":"D|B","noise":{"period":0,"frames":[0]},"toneOff":{"frames":[0]},"arp":{"steps":[0,3,7],"speed":1},"fade":2}],
        ['leadArp10', "Trill lead", 48, 96, {"volume":"DC|B","noise":{"period":0,"frames":[0,1]},"arp":{"steps":[0,3,8],"speed":1},"fade":2}]
      ]],
      ['buzz', [
        ['leadBuzz1', "Bending saw lead", 48, 96, {"volume":"FFF|0","noise":{"period":4,"frames":[0]},"toneOff":{"frames":[3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-7,-12,-16,0],"buzz":{"shape":12,"from":3},"lite":{"volume":"FFF|C","noise":{"period":4,"frames":[0]},"pitch":[-7,-12,-16,0]}}, -2],
        ['leadBuzz2', "Thud buzz lead", 48, 96, {"volume":"FFB0000000000000000000000000000000000000000000000|0","noise":{"period":31,"frames":[0]},"toneOff":{"frames":[3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[11,4,0],"buzz":{"shape":14,"endLow":true,"from":3},"lite":{"volume":"FFBCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC|C","noise":{"period":31,"frames":[0]},"pitch":[11,4,0]}}, -1],
        ['leadBuzz3', "Clipped round lead", 48, 96, {"volume":"C|00","noise":{"period":0,"frames":[0]},"toneOff":{"all":true},"buzz":{"shape":10,"endLow":true,"from":1},"lite":{"volume":"C|CC","noise":{"period":0,"frames":[0]},"toneOff":{"frames":[0]}}}, -1],
        ['leadBuzz4', "Round breathy lead", 48, 96, {"volume":"FFFFFFFFEEEEEEEEEEDDDDDDDDDDCCCCCCCCCCBBBBBBBBBBA|A","noise":{"period":0,"frames":[0]},"buzz":{"shape":10,"endLow":true},"lite":{"volume":"FFFFFFFFEEEEEEEEEEDDDDDDDDDDCCCCCCCCCCBBBBBBBBBBA|A","noise":{"period":0,"frames":[0]},"fade":2}}, -3],
        ['leadBuzz6', "Round lead", 48, 96, {"volume":"EED|D","buzz":{"shape":10,"endLow":true},"lite":{"volume":"EED|D","fade":2}}, -2],
        ['leadBuzz7', "Clipped saw lead", 48, 96, {"volume":"D|0","noise":{"period":0,"frames":[0]},"toneOff":{"all":true},"buzz":{"shape":12,"from":1},"lite":{"volume":"D|C","noise":{"period":0,"frames":[0]},"toneOff":{"frames":[0]}}}, -1],
        ['leadBuzz8', "Saw breathy lead", 48, 96, {"volume":"F|F","noise":{"period":0,"frames":[0]},"buzz":{"shape":12,"from":1},"lite":{"volume":"F|F","noise":{"period":0,"frames":[0]},"fade":2}}, -4],
        ['leadBuzz10', "Saw lead", 48, 96, {"volume":"FFEDC00000000|0","buzz":{"shape":8},"lite":{"volume":"CCCCCCCCCCCCC|C"}}, -1]
      ]],
      ['toneHiss', [
        ['leadToneHiss1', "Noisy lead", 48, 96, {"volume":"|ED","noise":{"period":9,"frames":[0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,32,34,36,38,40,42,44,46,48]},"pitch":[4,0],"fade":2}, -2],
        ['leadToneHiss2', "Thin breathy lead", 48, 96, {"volume":"DB8887776665555|0","noise":{"period":0,"frames":[0]},"toneOff":{"frames":[15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]}}, 2],
        ['leadToneHiss3', "Breathy lead", 48, 96, {"volume":"DDDCCBBAA998877|0","noise":{"period":0,"frames":[0]},"toneOff":{"frames":[15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[1,1,1,1,1,1,0]}, 1],
        ['leadToneHiss4', "Fading breathy lead", 48, 96, {"volume":"EEEEDDDDCCCCBBBBAAAA99998888777766665555444433332|2","noise":{"period":0,"frames":[0]},"fade":2}, -1],
        ['leadToneHiss6', "Quick fading lead", 48, 96, {"volume":"FFCC|BBBBBB","noise":{"period":0,"frames":[0]},"pitch":[1,1,0],"fade":2}, -1],
        ['leadToneHiss8', "Clipped breathy lead", 48, 96, {"volume":"EDDCCCBBBBAAAA999988888877777777|7","noise":{"period":0,"frames":[0]},"fade":2}],
        ['leadToneHiss10', "Swelling lead", 48, 96, {"volume":"9CBBA99ABCCCDEFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF|F","noise":{"period":0,"frames":[0]},"fade":2}, -4]
      ]]
    ]],
    ['bass', [
      ['plain', [
        ['bassPlain1', "Soft bass", 24, 60, {"volume":"FFFFFEEEFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF|F","fade":2}, -5],
        ['bassPlain3', "Long bass", 24, 60, {"volume":"FFEEDDCCCBBAAA999888877776666543|0"}, -2],
        ['bassPlain5', "Slow fading bass", 24, 60, {"volume":"CCCCCCCCCCCBBBBBBBBAAAAAAAA9999999988888888777777|7","fade":2}, -1],
        ['bassPlain6', "Steady bass", 24, 60, {"volume":"DCBB|B","fade":2}, -1],
        ['bassPlain7', "Tiny bass", 24, 60, {"volume":"FDC|0","pitch":[0,4,8,17]}],
        ['bassPlain8', "Very long bass", 24, 60, {"volume":"FFEEEDDDCCCBBBAAA99988877766655544433322211100000|0"}, -2]
      ]],
      ['arp', [
        ['bassArp1', "Falling bass", 24, 60, {"volume":"EDCBA98765432100000000000000000000000000000000000|0","pitch":[12,0]}],
        ['bassArp2', "Thud bass", 24, 60, {"volume":"FDB9|9","noise":{"period":20,"frames":[0,1,2]},"pitch":[19,0],"fade":2}],
        ['bassArp3', "Steady breathy bass", 24, 60, {"volume":"FED|CCCCCCCC","noise":{"period":0,"frames":[1,2]},"pitch":[12,19,12,0],"fade":2}, -2],
        ['bassArp4', "Bending breathy bass", 24, 60, {"volume":"FFDBCCCCBBBBAAAA9998887776665555|0","noise":{"period":0,"frames":[6]},"toneOff":{"frames":[6,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[6,2,-1,-3,0]}, -2],
        ['bassArp5', "Bending bright bass", 24, 60, {"volume":"FFEEEDDDCCCBCBAAA9B98887A7666555|0","noise":{"period":0,"frames":[0,6,12,18,24]},"toneOff":{"frames":[32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[10,3,-3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,14,12,10,0]}, -2],
        ['bassArp6', "Wobbly bending bass", 24, 60, {"volume":"FFEEEDDDCCCBDBAAA999888777666555|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,12,18,24,30]},"toneOff":{"frames":[3,4,5,6,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[12,9,4,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,14,12,10,0]}, -1],
        ['bassArp7', "Leaping bass", 24, 60, {"volume":"FEDCBA98765433333333333333|333333","arp":{"steps":[-12,12,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"speed":1},"fade":2}]
      ]],
      ['buzz', [
        ['bassBuzz1', "Falling saw bass", 24, 60, {"volume":"FDC|B","noise":{"period":0,"frames":[0]},"pitch":[19,0],"buzz":{"shape":12,"from":1},"lite":{"volume":"FDC|B","noise":{"period":0,"frames":[0]},"pitch":[19,0],"fade":2}}],
        ['bassBuzz2', "Ringing buzz bass", 24, 60, {"volume":"|BBBBBBBB","buzz":{"shape":14,"endLow":true},"lite":{"volume":"|BBBBBBBB","fade":2}}],
        ['bassBuzz4', "Round bass", 24, 60, {"volume":"|0000","buzz":{"shape":10,"endLow":true},"lite":{"volume":"|CCCC"}}],
        ['bassBuzz6', "Ringing round bass", 24, 60, {"volume":"AEBB|B","noise":{"period":0,"frames":[0]},"buzz":{"shape":10,"endLow":true,"from":1},"lite":{"volume":"AEBB|B","noise":{"period":0,"frames":[0]},"fade":2}}],
        ['bassBuzz7', "Round breathy bass", 24, 60, {"volume":"FFFDDBA987654321000000000000000000000000000000000|0","noise":{"period":0,"frames":[0]},"toneOff":{"frames":[16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"buzz":{"shape":10,"endLow":true,"from":5},"lite":{"volume":"FFFDDCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC|C","noise":{"period":0,"frames":[0]}}}, -2],
        ['bassBuzz8', "Saw bass", 24, 60, {"volume":"|F","buzz":{"shape":12},"lite":{"volume":"|F","fade":2}}, -14]
      ]],
      ['toneHiss', [
        ['bassToneHiss1', "Breathy bass", 24, 60, {"volume":"EEEDDDCCBBAA99887766550000000000|0","noise":{"period":0,"frames":[0]},"toneOff":{"frames":[22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]}}, -1],
        ['bassToneHiss2', "Fading bass", 24, 60, {"volume":"FFFFEEEEDDDDCCCCBBBBAAAA9999888877776666555544443|3","noise":{"period":0,"frames":[0]},"fade":2}, -3],
        ['bassToneHiss3', "Long bright bass", 24, 60, {"volume":"CDDDCCCBBBBAAA909988877766655544|0","noise":{"period":0,"frames":[0,20,25,30]},"toneOff":{"frames":[0,15,20,25,30,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]}}, -1],
        ['bassToneHiss4', "Quick fading bass", 24, 60, {"volume":"FFEDDDCBBAA99|8","noise":{"period":0,"frames":[0]},"fade":2}, -1],
        ['bassToneHiss5', "Clipped breathy bass", 24, 60, {"volume":"CEEDCCBBA9877654|4","noise":{"period":2,"frames":[0]},"toneOff":{"frames":[0]},"fade":2}, -1],
        ['bassToneHiss7', "Bright bass", 24, 60, {"volume":"BDAACCAC99BB9B88AA8A77997966886855775744664633553|5","noise":{"period":0,"frames":[4,5,10,11,16,17,22,23,28,29,34,35,40,41,46,47]},"toneOff":{"frames":[4,5,10,11,16,17,22,23,28,29,34,35,40,41,46,47]},"fade":2}]
      ]]
    ]],
    ['pad', [
      ['plain', [
        ['padPlain1', "Bending pad", 36, 84, {"volume":"EEEDDDAAA988DDCBBB888777CCCAAA777666BBBAAA777655A|A","pitch":[0,0,0,0,0,0,-3,-3,-3,-3,-3,-3,5,5,5,5,5,5,0,0,0,0,0,0,-3,-3,-3,-3,-3,-3,5,5,5,5,5,5,0,0,0,0,0,0,-3,-3,-3,-3,-3,-3,0],"fade":2}],
        ['padPlain2', "Slow fading pad", 36, 95, {"volume":"AABBCCCCCCCBBBBBBBBAAAAAAAA9999999988888888777777|7","fade":2}, 1],
        ['padPlain3', "Clipped slow pad", 33, 84, {"volume":"89AABBBCCCBBBBBAAA9988887777777788888888777777778|8","fade":2}, 1],
        ['padPlain4', "Slow steady pad", 36, 84, {"volume":"BBCCCCCDDDEEEDDDCCCCBBBBBBBB|BBBBBBBB","fade":2}, -1],
        ['padPlain5', "Steady pad", 36, 84, {"volume":"FED|CCCCCCC","fade":2}, -1],
        ['padPlain6', "Ringing steady pad", 36, 84, {"volume":"23333|44444","fade":2}, 8],
        ['padPlain8', "Very long pad", 36, 84, {"volume":"FEEDCCCBBBAAA999888777666555444333222111000000000|0"}]
      ]],
      ['arp', [
        ['padArp1', "Breathy pad", 36, 84, {"volume":"FEEEEEEEEEEEDDDDDDDDCCCCCCCCBBBBBBBBAAAAAAAA99999|9","noise":{"period":4,"frames":[0]},"arp":{"steps":[0,0,4,4,12,12,7,7],"speed":1},"fade":2}, -2],
        ['padArp2', "Steady fifth pad", 36, 84, {"volume":"FFFFEEEEFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF|F","arp":{"steps":[0,-12,-7,-12,-7,-19,-12],"speed":1},"pitch":[12],"fade":2}, -3],
        ['padArp3', "Minor pad", 36, 84, {"volume":"|EEEEEEEE","arp":{"steps":[3,7,12,19,24],"speed":1},"fade":2}, -2],
        ['padArp4', "Pulsing pad", 36, 84, {"volume":"BBAAABBBBCCCC|BBBBCCCCCBBBA999AA","arp":{"steps":[0,3,7,10,12,15,17,15,12,10,7,3],"speed":1},"fade":2}],
        ['padArp5', "Quick fading pad", 36, 84, {"volume":"EDCBAAA9998887776666555555555555|555555","arp":{"steps":[0,5,8,12],"speed":1},"fade":2}, 1],
        ['padArp6', "Wobbly major pad", 36, 84, {"volume":"AAAAAAAAAAA99999999999988888888888877777777777766|6","arp":{"steps":[0,7,4],"speed":1},"fade":2}, 2],
        ['padArp7', "Slow major pad", 36, 84, {"volume":"ABBCCDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD|D","arp":{"steps":[0,4,7],"speed":1},"fade":2}, -1],
        ['padArp8', "Low minor pad", 36, 84, {"volume":"|C","arp":{"steps":[0,7,3],"speed":1},"fade":2}]
      ]],
      ['buzz', [
        ['padBuzz1', "Round pad", 36, 84, {"volume":"DDCCCC|F","buzz":{"shape":10,"endLow":true},"lite":{"volume":"DDCCCC|F","fade":2}}, -3],
        ['padBuzz3', "Thud buzz pad", 36, 84, {"volume":"F|0","noise":{"period":17,"frames":[0]},"toneOff":{"frames":[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"buzz":{"shape":10,"endLow":true},"lite":{"volume":"C|C","noise":{"period":17,"frames":[0]}}}],
        ['padBuzz4', "Saw pad", 36, 84, {"volume":"234560000000EFFFF0000000FFFFF0000000FFFFF0000000F|F","buzz":{"shape":12},"lite":{"volume":"CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC|C","fade":2}}]
      ]]
    ]],
    ['kick', [
      ['plain', [
        ['kickPlain1', "Deep drop kick", 36, 60, {"volume":"FFEDDDCCCCCCBBBBBAA90000000000000000000000000000000000000000000|0","pitch":[96,-10,-14,-19,-21,-23,-25,-25,-26,-26,-15,-16,-17,-18,-19,-20,-20,-21,-22,-23,0]}, -2],
        ['kickPlain2', "Medium falling kick", 36, 60, {"volume":"FFFFFFECC|0","pitch":[0,-2,-5,-6,-8,-10,-11,-12,-14,0]}, -3],
        ['kickPlain3', "Low falling kick", 48, 72, {"volume":"FEDDCBBA9987765|0","pitch":[-11,-16,-18,-20,-21,-23,-23,-24,-24,-25,-26,-28,-29,-30,-31,0]}, -1],
        ['kickPlain4', "Low medium kick", 48, 72, {"volume":"FFFEB98887|0","pitch":[-8,-20,-16,-18,-21,-23,-24,-25,-27,-28,-29]}, -2],
        ['kickPlain5', "Short falling kick", 36, 60, {"volume":"FFEC|0","pitch":[0,-11,-16,-18,0]}, -1],
        ['kickPlain6', "Low short kick", 60, 84, {"volume":"FFDC|0","pitch":[-23,-29,-32,-38,0]}, -1],
        ['kickPlain8', "Tiny kick", 48, 72, {"volume":"FED|0","pitch":[-14,-18,-21,0]}, -1]
      ]],
      ['arp', [
        ['kickArp1', "High medium kick", 57, 81, {"volume":"DDDD188880000000000000000000000000000000000000000|0","pitch":[12,19,0]}],
        ['kickArp2', "Punchy fifth kick", 60, 84, {"volume":"DCBA98765432100|0","noise":{"period":0,"frames":[0,1]},"toneOff":{"frames":[13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"arp":{"steps":[7,2,-2],"speed":1}}, 2],
        ['kickArp3', "Medium fifth kick", 69, 93, {"volume":"AAAAA987542000000000000000000000|0","arp":{"steps":[19,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"speed":1}}, 2],
        ['kickArp4', "Trill kick", 48, 72, {"volume":"BA987654321|0","arp":{"steps":[-1,-3,-6,-9,-12,-15,-18,-21,-24,-27,0,0,0,0,0,0],"speed":1}}, 3],
        ['kickArp5', "Medium breathy kick", 24, 48, {"volume":"FFEDDDCCCCCCBBBBBAA90000000000000000000000000000000000000000000|0","noise":{"period":0,"frames":[0]},"toneOff":{"frames":[20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[96,18,16,12,0]}, -2],
        ['kickArp6', "Falling breathy kick", 46, 70, {"volume":"FFFF|0","noise":{"period":7,"frames":[0]},"toneOff":{"frames":[4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-8,-12,-14,-17,-20]}, -2],
        ['kickArp7', "High falling kick", 47, 71, {"volume":"EEEEDC0000000000000000000000000000000000000000000|0","noise":{"period":4,"frames":[0]},"toneOff":{"frames":[0,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[12,12,0]}, -1],
        ['kickArp8', "Short fifth kick", 64, 88, {"volume":"ECCB000000000000000000000000000000000000000000000|0","arp":{"steps":[12,7,0],"speed":1}}]
      ]],
      ['buzz', [
        ['kickBuzz1', "Round kick", 21, 36, {"volume":"000000|0","pitch":[24,12,0],"buzz":{"shape":14,"endLow":true},"lite":{"volume":"000000|0","pitch":[24,12,0]}}],
        ['kickBuzz2', "Punchy buzz kick", 50, 74, {"volume":"FFEDCCBBA8521000000000000000000000000000000000000|0","noise":{"period":0,"frames":[0]},"toneOff":{"frames":[13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-9,-13,-16,-19,-21,-23,-25,-27,-29,-31,-32,-33,-35,-36,-37,-38,-39,-40,-41,-41,-42,-43,-44,-44,-45,-46,-46,-47,-47,-48,-49,-49,-50,-50,-51,-51,-52,-52,-52,-53,-53,-54,-54,-54,-55,-55,-56,-56,-56,-57]}, -1],
        ['kickBuzz3', "Rising buzz kick", 47, 71, {"volume":"FFDC000000|0","pitch":[-14,-19,-22,-27,0],"buzz":{"shape":12,"from":4},"lite":{"volume":"FFDC000000|0","pitch":[-14,-19,-22,-27,0]}}, -14],
        ['kickBuzz4', "Breathy buzz kick", 48, 72, {"volume":"FFDB96|0","noise":{"period":14,"frames":[0]},"toneOff":{"frames":[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[0,-8,-14,-18,-21,-24,0]}],
        ['kickBuzz5', "Short buzz kick", 51, 75, {"volume":"EEEEE00000000000000000000000000000000000000000000|0","pitch":[12,19,0]}, -1],
        ['kickBuzz6', "Low buzz kick", 48, 72, {"volume":"FC6|0","pitch":[-19,-19,-27,0]}],
        ['kickBuzz7', "Tiny buzz kick", 48, 72, {"volume":"FEC|0","pitch":[-12,-15,-19,0]}, -1]
      ]],
      ['toneHiss', [
        ['kickToneHiss1', "Punchy kick", 60, 84, {"volume":"FFEDCBA98664|0","noise":{"period":14,"frames":[0]},"toneOff":{"frames":[12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-18,-21,-31,-37,-39,-41,-43,-45,-46,-47,-49,-50,-51]}, -1],
        ['kickToneHiss2', "Low breathy kick", 60, 84, {"volume":"FFFEDB96|0","noise":{"period":0,"frames":[0]},"toneOff":{"frames":[8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-16,-21,-27,-31,-34,-35,-37,-38,0]}, -2],
        ['kickToneHiss3', "Bending breathy kick", 48, 72, {"volume":"FEDCA|0","noise":{"period":8,"frames":[0]},"toneOff":{"frames":[5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-2,-5,-6,-8,-10,0]}],
        ['kickToneHiss4', "Thin short kick", 48, 72, {"volume":"FFEDC8|0","noise":{"period":0,"frames":[0]},"toneOff":{"frames":[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[0,-8,-14,-18,-21,-24,0]}, -1],
        ['kickToneHiss6', "Wobbly falling kick", 48, 72, {"volume":"FFFF000000000000000000000000000000000000000000000|0","noise":{"period":0,"frames":[0]},"toneOff":{"frames":[4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-8,-11,-18,-21]}, -2],
        ['kickToneHiss7', "Thud kick", 48, 72, {"volume":"FEDDB|0","noise":{"period":31,"frames":[0]},"toneOff":{"frames":[5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-7,-12,-21,-27,-30,0]}]
      ]]
    ]],
    ['snare', [
      ['arp', [
        ['snareArp1', "Deep drop snare", 60, 84, {"volume":"FDBA98765433221110000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16]},"toneOff":{"frames":[17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[20,-10,5,7,10,13,19,93,93,93,93,93,93,93,93,93,69,0]}],
        ['snareArp2', "Punchy fifth snare", 61, 85, {"volume":"CBA8621000000000000000000000000000000000000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6]},"toneOff":{"frames":[7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"arp":{"steps":[0,0,7,7],"speed":1}}, 3],
        ['snareArp3', "Fifth noisy snare", 60, 84, {"volume":"DCBA98765432100|0","noise":{"period":6,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12]},"toneOff":{"frames":[13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"arp":{"steps":[7,2,-2],"speed":1}}, 1],
        ['snareArp4', "Bending bright snare", 55, 79, {"volume":"FFEECCAA|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7]},"toneOff":{"frames":[8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[0,7,0]}, -2],
        ['snareArp5', "Wobbly bending snare", 60, 84, {"volume":"EEDCB9875|0","noise":{"period":3,"frames":[0,1,2,3,4,5,6,7,8]},"toneOff":{"frames":[9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[4,-9,-10,-12,-13,-15,-16,-18,0]}, -1],
        ['snareArp6', "Falling bright snare", 57, 81, {"volume":"FEDCA99864|0","noise":{"period":1,"frames":[0,1,2,3,4,5,6,7,8,9]},"toneOff":{"frames":[10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[12,0]}, -1],
        ['snareArp7', "Tiny falling snare", 67, 91, {"volume":"FFF|0","noise":{"period":0,"frames":[0,1]},"toneOff":{"frames":[3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[19,12,0]}, -2],
        ['snareArp8', "Quick fading snare", 58, 82, {"volume":"EEDCBCB987BABA876A9A97659898654878754376764326565|3","noise":{"period":8,"frames":[0,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"toneOff":{"frames":[7,8,9,14,15,16,21,22,23,28,29,30,35,36,37,42,43,44,49]},"pitch":[-23,-32,-18,-24,-25,-23,-28,-3,0,-3,-24,-22,-26,-28,0,-3,-3,-21,-25,-26,-25,-3,-3,0,-24,-25,-23,-28,-3,0,-3,-24,-22,-26,-28,0,-3,-3,-21,-25,-26,-25,-3,-3,0,-24,-25,-23,-28,-3]}, -2]
      ]],
      ['buzz', [
        ['snareBuzz1', "Rough buzz snare", 48, 72, {"volume":"FEEDDCCBBAA99887766554433221100000000000000000000|0","noise":{"period":31,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28]},"toneOff":{"frames":[29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-5,-8,-11,-14,-16,-18,-20,-21,-23,-24,-25,-27,-28,-29,-30,-31,-31,-32,-33,-34,-35,-35,-36,-37,-37,-38,-38,-39,-39,-40,-40,-41,-41,-42,-42,-43,-43,-44,-44,-45,-45,-45,-46,-46,-46,-47,-47,-47,-48]}, -2],
        ['snareBuzz2', "Long buzz snare", 38, 62, {"volume":"EEECAAAA86666666666666640000000000000000000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23]},"toneOff":{"frames":[3,5,7,9,11,13,15,17,19,21,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[3,2,1,-1,-1,-2,-2,-4,-3,-5,-5,-7,-7,-8,-8,-10,-10,-11,-11,-13,-13,-14,-15,-16]}, -1],
        ['snareBuzz3', "Wobbly buzz snare", 48, 72, {"volume":"FFFECCBCAA9A8878665644342212000000000000000000000|0","noise":{"period":15,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27]},"toneOff":{"frames":[3,7,11,15,19,23,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-1,-8,-8,-10,-6,-9,-8,-11,-7,-9,-8,-11,-8,-10,-9,-12,-9,-11,-10,-12,-9,-11,-10,-13,-10,-12,-11,-13,-11,-12,-12,-14,-11,-13,-12,-15,-12,-14,-13,-15,-12,-14,-13,-16,-13,-15,-14,-16,-14,-15]}, -3],
        ['snareBuzz4', "Punchy buzz snare", 48, 72, {"volume":"EDA76554333221|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13]},"toneOff":{"frames":[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[96,96,96,96,96,96,96,96,96,96,96,96,96,96,0]}, 1],
        ['snareBuzz5', "Falling buzz snare", 48, 72, {"volume":"FBBA987654321000000000000000000000000000000000000|0","noise":{"period":10,"frames":[1,2,3,4,5,6,7,8,9,10,11,12]},"toneOff":{"frames":[3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-12,-14,-19,-9,-14,-19,-22,-25,-27,-30,-31,-33,-35,-36,-38,-39,-40,-41,-42,-43,-44,-45,-46,-46,-47,-48,-48,-49,-50,-50,-51,-52,-52,-53,-53,-54,-54,-55,-55,-56,-56,-56,-57,-57,-58,-58,-58,-59,-59,-60]}, -2],
        ['snareBuzz6', "High buzz snare", 43, 67, {"volume":"EDCA87655544|0","noise":{"period":10,"frames":[0,1,2,3,4,5,6,7,8,9,10,11]},"toneOff":{"frames":[2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]}}],
        ['snareBuzz7', "Noisy buzz snare", 48, 72, {"volume":"EFFDDDAA7744100000000000000|0","noise":{"period":5,"frames":[0,3,4,5,6,7,8,9,10,11,12]},"toneOff":{"frames":[0,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[0,-3,-10,0,-8,-10,-14,-15,-18,-19,-21,-22,-24,-25,-27,-27,-29,0]}, -3],
        ['snareBuzz8', "Saw snare", 33, 57, {"volume":"B85432211011111|0","noise":{"period":6,"frames":[0,1,2,3,4,5,6,7,8]},"toneOff":{"frames":[0,1,2,3,4,5,6,7,8,9,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"buzz":{"shape":12,"from":10},"lite":{"volume":"B85432211011111|0","noise":{"period":6,"frames":[0,1,2,3,4,5,6,7,8]},"toneOff":{"frames":[0,1,2,3,4,5,6,7,8,9,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]}}}, 4]
      ]],
      ['toneHiss', [
        ['snareToneHiss1', "Long falling snare", 48, 72, {"volume":"FECA988888899999987654420000000000000000000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23]},"toneOff":{"frames":[3,5,7,9,11,13,15,17,19,21,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-2,-3,-4,-7,-6,-8,-8,-10,-10,-11,-11,-14,-14,-15,-15,-17,-18,-19,-19,-21,-21,-23,-23,-25]}, -1],
        ['snareToneHiss3', "Medium wobbly snare", 60, 84, {"volume":"FDCBBAAAA998877|0","noise":{"period":9,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14]},"toneOff":{"frames":[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-18,-21,-8,-18,-14,-21,-18,-24,-21,-27,-24,-29,-27,-31,-29,0]}, -1],
        ['snareToneHiss4', "Bending noisy snare", 48, 72, {"volume":"EEEDDDCCBBAA9999887654|0","noise":{"period":6,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21]},"toneOff":{"frames":[13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-6,-10,-11,-12,-12,-12,-13,-13,-14,-14,-15,-15,-16,0]}, -2],
        ['snareToneHiss5', "Falling noisy snare", 48, 72, {"volume":"FEDCBA98654321|0","noise":{"period":7,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13]},"toneOff":{"frames":[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[0,-2,-3,-5,-6,-8,-9,-10,-11,-12,-13,-14,-15,-15,0]}, -1],
        ['snareToneHiss6', "Short bright snare", 54, 78, {"volume":"EDBA98000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5]},"toneOff":{"frames":[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-6,-11,0]}, 1],
        ['snareToneHiss7', "Short noisy snare", 48, 72, {"volume":"FFFEDC|0","noise":{"period":7,"frames":[0,2,3,4,5]},"toneOff":{"frames":[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-2,-4,-5,-7,-8,-9,0]}, -3],
        ['snareToneHiss8', "Short breathy snare", 72, 96, {"volume":"FEDCBA|0","noise":{"period":0,"frames":[0,1,2]},"toneOff":{"frames":[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]}}, -1],
        ['snareToneHiss9', "Tiny snare", 21, 36, {"volume":"C6000000000000000000000000000000|0","noise":{"period":0,"frames":[0,1]},"toneOff":{"frames":[0,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]}}, 3]
      ]],
      ['hiss', [
        ['snareHiss1', "Long bright snare", 26, 50, {"volume":"DCCBBBBAAAA9999998888888800000000000000000000000000000000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24]},"toneOff":{"all":true}}],
        ['snareHiss2', "Slow fading snare", 21, 38, {"volume":"89AAAA87530000000000000000000000|00000","noise":{"period":31,"frames":[0,1,2,3,4,5,6,7,8,9]},"toneOff":{"all":true}}, 1],
        ['snareHiss3', "Medium noisy snare", 48, 72, {"volume":"FFFFEEDDCCBBAA987642000000000000|0","noise":{"period":14,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19]},"toneOff":{"all":true}}, -4],
        ['snareHiss4', "Short medium snare", 38, 62, {"volume":"FFEEDDCCA962|0","noise":{"period":12,"frames":[0,1,2,3,4,5,6,7,8,9,10,11]},"toneOff":{"all":true}}, -3],
        ['snareHiss5', "Medium rough snare", 31, 55, {"volume":"FEEDDCCBBAA998877000000000000000|0","noise":{"period":19,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16]},"toneOff":{"all":true}}, -3]
      ]]
    ]],
    ['hat', [
      ['arp', [
        ['hatArp1', "High bending hat", 63, 87, {"volume":"FEDCBA9876543210000000000000000000000000000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14]},"toneOff":{"frames":[15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[7,0]}, -1],
        ['hatArp2', "Medium leaping hat", 60, 84, {"volume":"FEDDCBBA99877655433211000000000000000000000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21]},"toneOff":{"frames":[22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[0,12,0]}, -1],
        ['hatArp3', "Minor hat", 57, 81, {"volume":"FFFFCBA987654321000000000000000000000000000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]},"toneOff":{"frames":[16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"arp":{"steps":[0,3,-5,0,3,7],"speed":1}}, -2],
        ['hatArp4', "Tiny bending hat", 48, 72, {"volume":"A7300000000000000000000000000000|0","noise":{"period":0,"frames":[0,1,2]},"toneOff":{"all":true},"pitch":[0,-2,-4,-6,-8,-10,-12,0]}, 5],
        ['hatArp5', "Major hat", 48, 72, {"volume":"D7|0","noise":{"period":0,"frames":[0,1]},"toneOff":{"all":true},"arp":{"steps":[4,7,0],"speed":1}}, 2],
        ['hatArp6', "Rising breathy hat", 69, 93, {"volume":"CDE|0","noise":{"period":0,"frames":[0,1,2]},"toneOff":{"all":true},"pitch":[-12,-12,0]}],
        ['hatArp7', "Very long hat", 68, 92, {"volume":"FFFFEEEEEDDDDDCCCCCBBBBBAAAAAA999998888887777766665555444333221|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62]},"toneOff":{"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14]},"pitch":[0,19,0]}, -3],
        ['hatArp8', "Leaping hat", 53, 77, {"volume":"FFEEEDDDCCCBBBAAA99988877766655544433322211100000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43]},"toneOff":{"frames":[44,45,46,47,48,49]},"pitch":[0,12,0]}, -2]
      ]],
      ['buzz', [
        ['hatBuzz1', "Long buzz hat", 48, 72, {"volume":"FFEDB99A88977866755644533422311200100000000000000|0","noise":{"period":0,"frames":[0,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,34]},"toneOff":{"frames":[5,6,8,9,11,12,14,15,17,18,20,21,23,24,26,27,29,30,32,33,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[96]}],
        ['hatBuzz2', "High buzz hat", 48, 72, {"volume":"FFFCCBBAA9988776655443322110000000000000000000000|0","noise":{"period":0,"frames":[0,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26]},"toneOff":{"frames":[27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-4,-7,-12,-13,-13,-14,-14,-15,-15,-16,-16,-17,-17,-18,-18,-19,-19,-20,-20,-21,-21,-22,-22,-22,-22,-23,-23,-24,-24,-24,-24,-25,-25,-26,-26,-26,-26,-27,-27,-27,-27,-28,-28,-28,-28,-29,-29,-29,-29,-30]}, -2],
        ['hatBuzz3', "Full buzz hat", 38, 62, {"volume":"DDCCBBAA99887766554433221100000000000000000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25]},"toneOff":{"frames":[26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-1,-1,-3,-3,-4,-5,-6,-7,-8,-8,-9,-9,-10,-11,-11,-12,-13,-13,-14,-14,-15,-15,-15,-16,-16,-17,-17,-17,-18,-18,-19,-19,-19,-20,-20,-20,-21,-21,-21,-22,-22,-22,-23,-23,-23,-23,-24,-24,-24,-25]}],
        ['hatBuzz4', "Falling buzz hat", 52, 76, {"volume":"FFEBAA9988776655443322110000000000000000000000000|0","noise":{"period":3,"frames":[0,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23]},"toneOff":{"frames":[24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-10,-18,-24,-6,-6,-11,-11,-15,-15,-18,-18,-20,-20,-23,-23,-25,-25,-26,-26,-28,-28,-29,-29,-31,-31,-32,-32,-33,-33,-34,-34,-35,-35,-36,-36,-37,-37,-38,-38,-39,-39,-40,-40,-41,-41,-41,-41,-42,-42,-43]}, -3],
        ['hatBuzz5', "Thin buzz hat", 48, 72, {"volume":"D987654321000000000000000000000000000000000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9]},"toneOff":{"all":true}}, 2],
        ['hatBuzz6', "Medium buzz hat", 67, 91, {"volume":"CBBAA99887766554433221100000000000000000000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22]},"toneOff":{"frames":[23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]}}, 2],
        ['hatBuzz7', "Low buzz hat", 55, 79, {"volume":"EDCBBA9876543210000000000000000000000000000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14]},"toneOff":{"frames":[15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-11,-15,-18,-20,-23,-24,-25,-26,-27,-28,-29,-30,-31,-32,-33,-33,-34,-35,-35,-36,-37,-37,-38,-38,-39,-39,-40,-40,-41,-41,-42,-42,-42,-43,-43,-44,-44,-44,-45,-45,-46,-46,-46,-47,-47,-47,-48]}]
      ]],
      ['toneHiss', [
        ['hatToneHiss1', "Long rising hat", 53, 77, {"volume":"FEEEEEEDDDCCCCBA98764321|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23]},"toneOff":{"frames":[3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-10,-14,-17,0]}, -2],
        ['hatToneHiss2', "Bending bright hat", 48, 72, {"volume":"ECA8654321000000000000000000000000000000000000000|0","noise":{"period":0,"frames":[1,2,3,4,5,6,7,8,9]},"toneOff":{"frames":[4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-5,-6,-8,-9,0]}, -1],
        ['hatToneHiss3', "High punchy hat", 48, 72, {"volume":"EDCBA98765432100000000000000000000000000000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13]},"toneOff":{"frames":[14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[96]}, 1],
        ['hatToneHiss4', "Medium falling hat", 36, 60, {"volume":"ECBA987654321000000000000000000000000000000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12]},"toneOff":{"frames":[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[14,0]}, 1],
        ['hatToneHiss5', "Noisy hat", 48, 72, {"volume":"FEC8675645342312010000000000000000000000000000000|0","noise":{"period":4,"frames":[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,17]},"toneOff":{"frames":[4,6,8,10,12,14,16,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-4,-8,-11]}, -2],
        ['hatToneHiss6', "Punchy hat", 59, 83, {"volume":"FEDBA98765432100000000000000000000000000000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13]},"toneOff":{"frames":[14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]}}],
        ['hatToneHiss7', "Punchy rising hat", 60, 84, {"volume":"FECA987654321000000000000000000000000000000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12]},"toneOff":{"frames":[3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-16,-16,-16,0]}]
      ]],
      ['hiss', [
        ['hatHiss1', "Long hat", 24, 48, {"volume":"DBBCCCCCAAA87777766666444333332211|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33]},"toneOff":{"all":true}}],
        ['hatHiss2', "Swelling hat", 48, 72, {"volume":"45689DCBA9876543210000000000000000000000000000000|0","noise":{"period":1,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17]},"toneOff":{"all":true}}, 2],
        ['hatHiss3', "Short hat", 76, 100, {"volume":"D9531000000000000000000000000000|0","noise":{"period":0,"frames":[0,1,2,3,4]},"toneOff":{"all":true}}, 2],
        ['hatHiss6', "Tiny hat", 88, 112, {"volume":"EDB|00","noise":{"period":0,"frames":[0,1,2]},"toneOff":{"all":true}}, 1],
        ['hatHiss8', "Wobbly hat", 50, 74, {"volume":"DDDCCCBBBBAA9999887777665555443333221111000000000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39]},"toneOff":{"all":true},"pitch":[0,0,0,0,0,0,0,0,-1,0,0,0,0,0,-1,0,0,0,0,0,-1,0,0,0,0,0,-1,0,0,0,0,0,-1,0,0,0,0,0,-1,0,0,0,0,0,-1,0]}]
      ]]
    ]],
    ['effect', [
      ['plain', [
        ['effectPlain1', "Quick fading zap", 60, 84, {"volume":"FFFFEDCBA987|6","pitch":[-15,-20,-26,-30,-33,-35,-35,-37,-38,-39,-40,-41,-42],"fade":2}, -2],
        ['effectPlain2', "Ringing falling zap", 60, 84, {"volume":"FDDCCCCCCCBB|BBB","pitch":[-21,-24,-27,-29,-31,-32,-32,-34,-34,-35,-37,-38,-39,-40,-41],"fade":2}, -1],
        ['effectPlain3', "Falling zap", 48, 72, {"volume":"FDCA987654321000000000000000000000000000000000000|0","pitch":[-16,-21,-25,-26,-27,-28,-28,-29,-30,-30,-31,-32,-32,-33,-34,-34,-35,-35,-36,-36,-37,-37,-38,-38,-38,-39,-39,-40,-40,-40,-41,-41,-42,-42,-42,-43,-43,-43,-44,-44,-44,-44,-45,-45,-45,-46,-46,-46,-46,-47]}],
        ['effectPlain4', "Long wobbly zap", 48, 72, {"volume":"DDDDDDDDDDDDDDDDDDDDDDDDDDDCCBA9|0","pitch":[0,96,0,0,0,0,0,96,0,0,0,0,0,96,0,0,0,0,0,96,0,0,0,0,0,96,0,0,0,0,0,96,0]}, -2],
        ['effectPlain5', "Low long zap", 52, 76, {"volume":"FFEECCBBAA998877665544332211000000000000000000000|0","pitch":[-10,-16,-21,-24,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30,-27,-30]}, -1],
        ['effectPlain6', "Rising zap", 47, 71, {"volume":"FFDC|C","pitch":[-14,-19,-22,-27,0],"fade":2}, -2]
      ]],
      ['arp', [
        ['effectArp1', "Bending fading zap", 52, 76, {"volume":"DDDDCCCCCBA999999999999999999999|9999999","pitch":[0,24,0,24,0],"fade":2}],
        ['effectArp2', "Bending steady zap", 65, 89, {"volume":"F|F","noise":{"period":0,"frames":[0]},"pitch":[-3,24,0],"fade":2}, -4],
        ['effectArp3', "Deep drop zap", 27, 51, {"volume":"FEEDDBA987654321000000000000000000000000000000000|0","noise":{"period":0,"frames":[0]},"toneOff":{"frames":[16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[24,12,0]}],
        ['effectArp4', "Steady fifth zap", 62, 86, {"volume":"FFEDC|CCCCC","noise":{"period":0,"frames":[0]},"arp":{"steps":[12,-5,-12,0,12,0,-12],"speed":1},"fade":2}, -2],
        ['effectArp5', "Fifth bright zap", 57, 81, {"volume":"FFFFFDDDEEEEDEEEEEEEECCCDDDDCDDDDDDDDBBBCCCCBCCCC|C","noise":{"period":0,"all":true},"arp":{"steps":[12,-5,-12,0,12,0,-12],"speed":1},"fade":2}, -1],
        ['effectArp6', "Minor zap", 57, 81, {"volume":"EEEEEBBBCCCCCCCCDDDDDAAABBBBBBBBCCCCC999AAAAAAAAB|B","noise":{"period":0,"all":true},"arp":{"steps":[3,7,19,12,0],"speed":1},"fade":2}],
        ['effectArp7', "Fifth breathy zap", 21, 45, {"volume":"FFEDEDCDCBCBABA9A98987876765654543432321210100000|0","noise":{"period":0,"frames":[0]},"toneOff":{"frames":[42,44,45,46,47,48,49]},"arp":{"steps":[12,-5,-12,0,12,0,-12],"speed":1}}, -1]
      ]],
      ['buzz', [
        ['effectBuzz1', "Round zap", 21, 38, {"volume":"FFF|0","pitch":[27,20,10,0],"buzz":{"shape":10,"endLow":true,"from":2},"lite":{"volume":"FFC|C","pitch":[27,20,10,0]}}, -14],
        ['effectBuzz2', "High saw zap", 24, 48, {"volume":"CBA|AA","pitch":[24,0],"buzz":{"shape":8},"lite":{"volume":"CBA|AA","pitch":[24,0],"fade":2}}],
        ['effectBuzz3', "Wobbly buzz zap", 48, 72, {"volume":"FEB9|0","pitch":[-10,-15,-17,-19,-96],"buzz":{"shape":12,"from":4},"lite":{"volume":"FEB9|C","pitch":[-10,-15,-17,-19,-96]}}, -2],
        ['effectBuzz4', "Saw zap", 48, 72, {"volume":"FEE0000000000000000000000000000000000000000000000|0","pitch":[-11,-16,-25,-96],"buzz":{"shape":12,"from":3},"lite":{"volume":"FEECCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC|C","pitch":[-11,-16,-25,-96]}}, -2],
        ['effectBuzz5', "Falling saw zap", 48, 72, {"volume":"FFFC000000000000000000000000000000000000000000000|0","noise":{"period":7,"frames":[0]},"toneOff":{"frames":[4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-8,-14,-18,-21],"buzz":{"shape":12,"from":4},"lite":{"volume":"FFFCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC|C","noise":{"period":7,"frames":[0]},"pitch":[-8,-14,-18,-21]}}, -2],
        ['effectBuzz6', "Fifth round zap", 21, 43, {"volume":"9DD|A","noise":{"period":0,"frames":[0]},"arp":{"steps":[12,-5,-12,0,12,0,-12],"speed":1},"buzz":{"shape":10,"endLow":true,"from":1},"lite":{"volume":"9DD|A","noise":{"period":0,"frames":[0]},"arp":{"steps":[12,-5,-12,0,12,0,-12],"speed":1},"fade":2}}, 2],
        ['effectBuzz7', "Wobbly saw zap", 52, 76, {"volume":"CCCCCCCCCCCBBBBBBAAAAAA99999988888877777766666655|5","pitch":[0,0,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12],"buzz":{"shape":12},"lite":{"volume":"CCCCCCCCCCCBBBBBBAAAAAA99999988888877777766666655|5","pitch":[0,0,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12,0,12,0,-12],"fade":2}}]
      ]],
      ['toneHiss', [
        ['effectToneHiss1', "Falling steady zap", 48, 72, {"volume":"FFFEE|C","noise":{"period":0,"frames":[0]},"pitch":[-7,-11,-16,-20,-23,-21],"fade":2}, -2],
        ['effectToneHiss2', "Long breathy zap", 45, 69, {"volume":"FFEEDDCCBBAA9988776655443322110000000000000000000|0","noise":{"period":0,"frames":[0]},"toneOff":{"frames":[30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49]},"pitch":[-3,-6,-8,-10,-12,-13,-15,-16,-17,-18,-20,-21,-22,-22,-23,-24,-25,-26,-26,-27,-28,-29,-29,-30,-30,-31,-31,-32,-32,-33,-33,-34,-34,-35,-35,-36,-36,-37,-37,-37,-38,-38,-38,-39,-39,-39,-40,-40,-40,-41]}, -1],
        ['effectToneHiss4', "High bright zap", 48, 72, {"volume":"FFEEEDDDCCCBBBAAA99988877766655544433322211100000|0","noise":{"period":0,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43]},"toneOff":{"frames":[44,45,46,47,48,49]},"pitch":[96]}],
        ['effectToneHiss5', "Falling breathy zap", 38, 62, {"volume":"FFFEEEDDDCCCBBBAAA9998887776665554443332221110000|0","noise":{"period":5,"frames":[0]},"toneOff":{"frames":[45,46,47,48,49]},"pitch":[-1,-1,-2,-3,-4,-4,-5,-6,-6,-7,-7,-8,-9,-9,-9,-10,-11,-11,-12,-12,-12,-13,-13,-14,-14,-14,-15,-15,-16,-16,-16,-17,-17,-17,-18,-18,-18,-19,-19,-19,-19,-20,-20,-20,-20,-21,-21,-21,-22]}, -2],
        ['effectToneHiss6', "Wobbly steady zap", 48, 72, {"volume":"|FFFFFFFFFEEEFFFFFFFFFFFF","noise":{"period":0,"frames":[0,2,3,4,5,6,7,8,9,10,11,12,18,24,26,27,28,29,30,31,32,33,34,35,36,42,48]},"pitch":[1,-1,-3,20,31,42,52,42,31,20,8,20,19,32,20,20,20,20,14,26,15],"fade":2}, -3]
      ]],
      ['hiss', [
        ['effectHiss1', "Fading bright zap", 64, 88, {"volume":"EEEEEDDDDDCCCCCBBBBBAAAAA999998888877777666665555|5","noise":{"period":0,"all":true},"toneOff":{"all":true},"fade":2}, 1],
        ['effectHiss2', "Full zap", 48, 72, {"volume":"|F","noise":{"period":0,"all":true},"toneOff":{"all":true},"fade":2}, -1],
        ['effectHiss4', "Very long zap", 26, 50, {"volume":"EEDDCCBBAA99888877777666666555554444433333333322222222211111111|0","noise":{"period":3,"frames":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62]},"toneOff":{"all":true}}, 1]
      ]]
    ]]
  ];
})();
