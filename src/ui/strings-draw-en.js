// SPDX-License-Identifier: GPL-3.0-or-later
// Draw a wave (SND-025): its English wording. The buzz shape names are
// D0k's (help text W.14); the rest are stand-ins until the help text
// settles them.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    'buzz.shape.0': 'Fade once', 'buzz.shape.1': 'Fade once', 'buzz.shape.2': 'Fade once', 'buzz.shape.3': 'Fade once', 'buzz.shape.9': 'Fade once',
    'buzz.shape.4': 'Rise once, then silent', 'buzz.shape.5': 'Rise once, then silent', 'buzz.shape.6': 'Rise once, then silent',
    'buzz.shape.7': 'Rise once, then silent', 'buzz.shape.15': 'Rise once, then silent',
    'buzz.shape.8': 'Sawtooth down', 'buzz.shape.10': 'Triangle', 'buzz.shape.11': 'Fade, then loud', 'buzz.shape.12': 'Sawtooth up',
    'buzz.shape.13': 'Rise and hold', 'buzz.shape.14': 'Triangle (rising first)',
    'sounds.make.draw': 'Draw a wave',
    'make.draw.sub': 'Draw the shape of the sound; the chip plays the closest it can',
    'draw.title': 'Draw a wave',
    'draw.starts': 'Start from',
    'draw.start.square': 'Square',
    'draw.start.sawtooth': 'Sawtooth',
    'draw.start.triangle': 'Triangle',
    'draw.tools': 'Draw with',
    'draw.tool.freehand': 'Freehand',
    'draw.tool.line': 'Line',
    'draw.tool.blocks': 'Blocks',
    'draw.across': 'Blocks across',
    'draw.box': 'One cycle of the wave. Draw in it.',
    'draw.note': 'Note',
    'draw.hear.chip': 'Play',
    'draw.stop': 'Stop',
    'draw.undo': 'Undo',
    'draw.close': 'How close: {n}%',
    'draw.uses': '{way} · {cost}',
    'draw.other': '{way} · {n}%',
    'draw.cost.none': 'nothing special',
    'draw.cost.buzz': 'uses the one buzz',
    'draw.cost.hiss': 'uses the hiss all three channels share',
    'draw.way.tone': 'Square tone',
    'draw.way.buzz': '{shape} buzz, following the note',
    'draw.way.buzz-tone': '{shape} buzz and the tone together',
    'draw.way.tone+hiss': 'Square tone with hiss',
    'draw.way.octave': 'Tone with {shape} buzz an octave below',
    'draw.way.fifth': 'Tone with {shape} buzz a fifth below',
    'draw.stand-in': 'Another part uses the buzz, so this part plays its plain-tone stand-in where they meet.',
    'draw.out-of-tune': 'At this note the buzz is {cents} cents out of tune; lower notes are closer.',
    'draw.flat': 'Draw a wave with some height to hear it.',
    'draw.use': 'Use it for this instrument',
    'draw.used': 'This instrument now plays the {way}. Undo to keep what it had.',
    'draw.used.near': 'An instrument can\'t hold the buzz below the note, so this instrument now plays the {way}, the closest way it can hold. Undo to keep what it had.'
  });
})();
