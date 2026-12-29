// SPDX-License-Identifier: 0BSD
// The lite compact player, program build (.tap export): the compact player without the five rarer effects #E1 to #E5.
// Assembled from compact.asm with NO_GLIDE, NO_LINE, NO_STEP, NO_ONOFF, NO_ENVSLIDE defined, by scripts/build-players.js with sjasmplus 1.24.0.
// Made by that script: run npm run players after changing the source; never
// edit this file by hand.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var players = App.players = App.players || {};
  players.compactLite = Object.freeze({
    source: 'compact.asm',
    origin: 24576,
    size: 1530,
    hex: (
    'cd3160cd0f6020fbcd0f6028fb1818fb76cd44613a6ebdb720083e3fdbfe2fe601c9cd256118f3cd256176cd1a6020fac92100bd1101bd01bf023600edb021ff651160bd06057e23e5666fd511fa6519d1eb73237223ebe12310eb2a62bded4b' +
    '64bd1180becdd0602a64bded4b66bd1180bfcdd0602a68bd11a0bf0610eb732c722ceb7dc6106f30012410f13afd656f179f672284bd3afe653d3286bd3afa65326abd3e01326bbd3eff3279bd326dbd0100bdcdeb600101becdeb600102bfcd' +
    'eb60cd43623e3f32e7bdcdb961c32561b7e5ed42e1c87e23e5666fc501fa6509c1eb732c722cebe12318e5602e28717987c6e02e257779c6e82e26773e010c0d28038718fa2e27772e0436fded5b80be2e06732c722c36f72c3665ed5b68bd2e' +
    '0c732c72c901fdff3e07ed7906bf3e3fed79160806ffed5106bfafed79147afe0b20f1c93a6ebdb7c0af327cbd327abd327bbd216bbd35202306bdcd9362dab161cd146406becd9362cd146406bfcd9362cd14643a6abd326bbd180f06bdcd14' +
    '6406becd146406bfcd14642a71bded5b7abd1922ebbd3a6fbd2170bd86e61f32e6bd3a7cbd32e7bdcdb9613eff3279bdc93e01326ebdc3256121e0bd01fdff1600ed5106c0eda306ff14ed5106c0eda306ff14ed5106c0eda306ff14ed5106c0' +
    'eda306ff14ed5106c0eda306ff14ed5106c0eda306ff14ed5106c0eda306ff14ed5106c0eda306ff14ed5106c0eda306ff14ed5106c0eda306ff14ed5106c0eda306ff14ed5106c0eda306ff14ed5106c0eda306ff143a79bdfeffc8ed5106bf' +
    'ed79c93a6dbd3c21fb65be38073afc65feff37c8326dbdc5210966856f3001246e2600545d291929ed5b60bd1916bdcd806214cd806214cd8062c1af326fbdc91e007ec6fa12231c7ece6512231caf121c12c9602e027eb7280235c92e005e2c' +
    '561a3c200f2e287eb7c0cd4362d8602e005e2c56af327ebd1ab7f2796313fea0384efeb0385cfec03834fee0d24263fed038242819d6d03279bd1a3271bd131a3272bd132e0e3601af2e0b7718caaf2e0e772e0b7718c1d6c02e037718ba87c6' +
    '406f26bf4e2c7e602e0d772d71c3b86287c6806f26be4e2c7e602e07772d71c3b862d6a1380b87c6806f26bf4e2c7e18040ef73e65602e09772d712e0b3600c3b862fee72827fee8282b4f3a7ebdb720061bed537dbd1379d6e021ee63856f30' +
    '01247e60835fd2b86214c3b8621a13326fbdc3b86213c3b862132e00732c72fe6038092829d6612e027718454faf2e0a772c772e0f772c772c772c772c772c772c772c772c772e04712c3601181daf2e0a772c772e0f772c772c772c772c772c' +
    '772c772c772c772e0536002e037e2e02773a7ebdb7c8ed5b7dbd1afe80380d13fee72805cdf66318f11318eea7c90303010102030101fee1380afee3fee51a13326abdc91a132e17772c772c1a13772c1a1377c9602e057eb7caee652e065e2c' +
    '561a327fbde63f4f131a3280bd132e0a7eb9d2d865344f3a7fbde6c02834cb21fe40281acb2179835f3001141a3282bd131a3283bd131a4f131a5759182579835f3001141a3282bd131a3283bd110000181179835f3001141a3282bdaf3283bd' +
    '1100002e137e835f2c7e8a573a82bd173003722d73d52e085e2c561a4f131a3281bd132e0b7eb938043a81bd77835f3001147e3cb938033a81bd771a5f179f572e047e6f179f6719ed5b84bdb7ed527cb720093a86bdbd300d6f180a2e00fae6' +
    '643a86bd18f3260029ed5b66bd197e23666fd119eb602e157e835f2c7e8ae60f572e256e26bd732c72602e177eb728173d7720132c7e2d772e195e2c562e157e83774f2c7e8a773a83bde6c028132e0ffe407e2007fef12808351805fe0f2801' +
    '342e0f3a82bde60f86f24d65affe1038023e0f2e0c865f2c7ece00571a4f3a82bde64028082e0e7eb72802cbe12e266e26bd71603a83bde61ffe103802f6e04f3a82bde62028132e107e814f3a83bde620280171793270bd1820795f179f572e' +
    '117e835f2c7e8a573a83bde6202803722d732a7abd19227abd602e275e3a82bd4f3a7cbdcb612001b3cb23cb23cb23cb692001b3327cbdc9280c3a80bdb930063c773dc336643a80bd7779c336642e266e26bd360060c9010000'
    ),
    labels: Object.freeze({
    PAGE3_TOP: 192,
    ROWS_K1: 5,
    ROWS_K2: 8,
    ROWS_K3: 13,
    W_RUN0: 48688,
    W_RUN1: 48832,
    W_RUN2: 48944,
    W_RUN3: 49088,
    b0: 48514,
    b1: 48515,
    basenoise: 48495,
    envperiod: 48497,
    envslideamt: 48499,
    envslidecnt: 48501,
    envslidedly: 48502,
    envslidestep: 48503,
    envtotal: 48506,
    finished: 48494,
    framenoise: 48496,
    fx_effect: 25590,
    fx_extra: 25582,
    fxstart: 48509,
    lastnote: 48518,
    lowest: 48516,
    mixer: 48508,
    notetab: 48486,
    oloop: 48513,
    orn_none: 26103,
    ornaments: 49024,
    orntab: 48484,
    pattab: 48480,
    play: 24900,
    play_channel: 25620,
    position: 48493,
    program: 24576,
    read_row: 25235,
    regs: 48608,
    rowcnt: 48491,
    rows: 49056,
    scratch: 48506,
    scratch_size: 10,
    shape: 48505,
    shdr: 48511,
    sloop: 48512,
    sndtab: 48482,
    song: 26106,
    sounds: 48768,
    speed: 48490,
    start: 24625,
    start_pattern: 25155,
    stop: 24869,
    volrows: 48488,
    work_area: 48384,
    work_size: 704,
    write_regs: 25017
    })
  });
})();
