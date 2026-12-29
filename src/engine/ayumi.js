// SPDX-License-Identifier: MIT
// AY-3-8910 and YM2149 sound chip emulation.
//
// This file is a port to JavaScript of ayumi by Peter Sovietov
// (https://github.com/true-grue/ayumi, ayumi.c and ayumi.h as of 24 November
// 2021), which is under the MIT licence:
//
//   Copyright (c) Peter Sovietov, http://sovietov.com
//
//   Permission is hereby granted, free of charge, to any person obtaining a
//   copy of this software and associated documentation files (the
//   "Software"), to deal in the Software without restriction, including
//   without limitation the rights to use, copy, modify, merge, publish,
//   distribute, sublicense, and/or sell copies of the Software, and to permit
//   persons to whom the Software is furnished to do so, subject to the
//   following conditions:
//
//   The above copyright notice and this permission notice shall be included
//   in all copies or substantial portions of the Software.
//
//   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS
//   OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
//   MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN
//   NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
//   DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
//   OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE
//   USE OR OTHER DEALINGS IN THE SOFTWARE.
//
// The port keeps the original's arithmetic step for step; a test compares
// its output with the original C code's, sample by sample. Added here: the
// register-level calls (setRegisters, process into buffers) and the wrapping
// that lets the same source run on the audio thread.
//
// HOW THIS FILE IS BUILT (ADR-0013). Everything the chip needs is inside the
// one function `chipCode` and it refers to nothing outside itself: what it
// needs from the chip table (core/chips.js) it is given as plain values
// (App.engine.chipSpec). The page calls it directly; the audio thread is given its source text
// (App.engine.chipCodeText) and calls it there. So there is one copy of the
// emulation, and what is heard is the same by either route.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var engine = App.engine = App.engine || {};

  // spec: { levels: { chip id: 32 levels }, reference: the chip id a chip
  // left without one plays as }.
  function chipCode(spec) {
    'use strict';
    var TONE_CHANNELS = 3;
    var DECIMATE_FACTOR = 8;
    var FIR_SIZE = 192;
    var DC_FILTER_SIZE = 1024;

    // Output level for each of the 32 internal volume steps, one table for
    // each chip the engine plays, by its id: the chip table's (core/chips.js),
    // given to this function as plain values, so the code stays whole on the
    // audio thread.
    var DAC_TABLES = {};
    Object.keys(spec.levels).forEach(function (id) { DAC_TABLES[id] = new Float64Array(spec.levels[id]); });

    // The decimation filter: 192 taps, symmetric about tap 96. FIR_HALF[k] is
    // the weight of taps k and 192 - k, for k = 0..95; FIR_CENTRE is tap 96.
    var FIR_HALF = new Float64Array([
      0, -0.0000046183113992051936, -0.00001117761640887225, -0.000018610264502005432,
      -0.000025134586135631012, -0.000028494281690666197, -0.000026396828793275159, -0.000017094212558802156,
      0, 0.000023798193576966866, 0.000051281160242202183, 0.00007762197826243427,
      0.000096759426664120416, 0.00010240229300393402, 0.000089344614218077106, 0.000054875700118949183,
      0, -0.000069839082210680165, -0.0001447966132360757, -0.00021158452917708308,
      -0.00025535069106550544, -0.00026228714374322104, -0.00022258805927027799, -0.00013323230495695704,
      0, 0.00016182578767055206, 0.00032846175385096581, 0.00047045611576184863,
      0.00055713851457530944, 0.00056212565121518726, 0.00046901918553962478, 0.00027624866838952986,
      0, -0.00032564179486838622, -0.00065182310286710388, -0.00092127787309319298,
      -0.0010772534348943575, -0.0010737727700273478, -0.00088556645390392634, -0.00051581896090765534,
      0, 0.00059548767193795277, 0.0011803558710661009, 0.0016527320270369871,
      0.0019152679330965555, 0.0018927324805381538, 0.0015481870327877937, 0.00089470695834941306,
      0, -0.0010178225878206125, -0.0020037400552054292, -0.0027874356824117317,
      -0.003210329988021943, -0.0031540624117984395, -0.0025657163651900345, -0.0014750752642111449,
      0, 0.0016624165446378462, 0.0032591192839069179, 0.0045165685815867747,
      0.0051838984346123896, 0.0050774264697459933, 0.0041192521414141585, 0.0023628575417966491,
      0, -0.0026543507866759182, -0.0051990251084333425, -0.0072020238234656924,
      -0.0082672928192007358, -0.0081033739572956287, -0.006583111539570221, -0.0037839040415292386,
      0, 0.0042781252851152507, 0.0084176358598320178, 0.01172566057463055,
      0.013550476647788672, 0.013388189369997496, 0.010979501242341259, 0.006381274941685413,
      0, -0.007421229604153888, -0.01486456304340213, -0.021143584622178104,
      -0.02504275058758609, -0.025473530942547201, -0.021627310017882196, -0.013104323383225543,
      0, 0.017065133989980476, 0.036978919264451952, 0.05823318062093958,
      0.079072012081405949, 0.097675998716952317, 0.11236045936950932, 0.12176343577287731
    ]);
    var FIR_CENTRE = 0.125;
    // The pairs that weigh something (every eighth weighs nothing), in order,
    // so the loop below adds the same terms in the same order without testing
    // each tap for zero on every sample.
    var TAP_INDEX = [], TAP_WEIGHT = [];
    for (var tap = 1; tap < 96; tap++) {
      if (FIR_HALF[tap] !== 0) { TAP_INDEX.push(tap); TAP_WEIGHT.push(FIR_HALF[tap]); }
    }
    TAP_INDEX = new Int32Array(TAP_INDEX);
    TAP_WEIGHT = new Float64Array(TAP_WEIGHT);
    var TAP_COUNT = TAP_INDEX.length;

    // Envelope shapes: what the envelope does in its first and second half.
    var SLIDE_DOWN = 0, SLIDE_UP = 1, HOLD_BOTTOM = 2, HOLD_TOP = 3;
    var ENVELOPES = [
      [SLIDE_DOWN, HOLD_BOTTOM], [SLIDE_DOWN, HOLD_BOTTOM], [SLIDE_DOWN, HOLD_BOTTOM], [SLIDE_DOWN, HOLD_BOTTOM],
      [SLIDE_UP, HOLD_BOTTOM], [SLIDE_UP, HOLD_BOTTOM], [SLIDE_UP, HOLD_BOTTOM], [SLIDE_UP, HOLD_BOTTOM],
      [SLIDE_DOWN, SLIDE_DOWN], [SLIDE_DOWN, HOLD_BOTTOM], [SLIDE_DOWN, SLIDE_UP], [SLIDE_DOWN, HOLD_TOP],
      [SLIDE_UP, SLIDE_UP], [SLIDE_UP, HOLD_TOP], [SLIDE_UP, SLIDE_DOWN], [SLIDE_UP, HOLD_BOTTOM]
    ];

    // options: { clock, sampleRate, type: a chip id the engine plays (the
    // reference chip when left out) }
    function Ayumi(options) {
      var o = options || {};
      if (!(o.clock > 0) || !(o.sampleRate > 0)) throw new RangeError('clock and sampleRate must be above zero');
      if (o.type !== undefined && !Object.prototype.hasOwnProperty.call(DAC_TABLES, o.type)) throw new RangeError('type must be a chip the engine plays');
      this.type = o.type || spec.reference;
      this.clock = o.clock;
      this.sampleRate = o.sampleRate;
      this.step = o.clock / (o.sampleRate * 8 * DECIMATE_FACTOR);
      // The chip is stepped at clock / 8 and the output is made at eight times
      // the sample rate before filtering; that needs the sample rate to be
      // above clock / 64.
      if (!(this.step < 1)) throw new RangeError('sampleRate is too low for this clock');
      this.dacTable = DAC_TABLES[this.type];

      this.tonePeriod = new Int32Array(TONE_CHANNELS);
      this.toneCounter = new Int32Array(TONE_CHANNELS);
      this.tone = new Int32Array(TONE_CHANNELS);
      this.tOff = new Int32Array(TONE_CHANNELS);
      this.nOff = new Int32Array(TONE_CHANNELS);
      this.eOn = new Int32Array(TONE_CHANNELS);
      this.volume = new Int32Array(TONE_CHANNELS);
      this.panLeft = new Float64Array(TONE_CHANNELS);
      this.panRight = new Float64Array(TONE_CHANNELS);

      this.noisePeriod = 0;
      this.noiseCounter = 0;
      this.noise = 1;
      this.envelopeCounter = 0;
      this.envelopePeriod = 0;
      this.envelopeShape = 0;
      this.envelopeSegment = 0;
      this.envelope = 0;

      this.x = 0;
      this.cLeft = new Float64Array(4);
      this.yLeft = new Float64Array(4);
      this.cRight = new Float64Array(4);
      this.yRight = new Float64Array(4);
      this.firLeft = new Float64Array(FIR_SIZE * 2);
      this.firRight = new Float64Array(FIR_SIZE * 2);
      this.firIndex = 0;
      this.dcSumLeft = 0;
      this.dcSumRight = 0;
      this.dcDelayLeft = new Float64Array(DC_FILTER_SIZE);
      this.dcDelayRight = new Float64Array(DC_FILTER_SIZE);
      this.dcIndex = 0;
      this.left = 0;
      this.right = 0;

      this.setEnvelope(1);
      for (var i = 0; i < TONE_CHANNELS; i++) this.setTone(i, 1);
    }

    // pan: 0 = left, 1 = right. equalPower keeps the loudness level as a
    // channel moves across; otherwise the two sides add up to 1.
    Ayumi.prototype.setPan = function (index, pan, equalPower) {
      if (equalPower) {
        this.panLeft[index] = Math.sqrt(1 - pan);
        this.panRight[index] = Math.sqrt(pan);
      } else {
        this.panLeft[index] = 1 - pan;
        this.panRight[index] = pan;
      }
    };

    // Added to the port: how much of a channel reaches each side, set
    // directly (0 = none, 1 = all of it). Used for stereo as hardware wires
    // it, where a channel in the centre is at full level in both sides.
    Ayumi.prototype.setLevels = function (index, left, right) {
      this.panLeft[index] = left;
      this.panRight[index] = right;
    };

    Ayumi.prototype.setTone = function (index, period) {
      period &= 0xfff;
      this.tonePeriod[index] = (period === 0 ? 1 : 0) | period;
    };

    Ayumi.prototype.setNoise = function (period) {
      period &= 0x1f;
      this.noisePeriod = (period === 0 ? 1 : 0) | period;
    };

    Ayumi.prototype.setMixer = function (index, tOff, nOff, eOn) {
      this.tOff[index] = tOff & 1;
      this.nOff[index] = nOff & 1;
      this.eOn[index] = eOn ? 1 : 0;
    };

    Ayumi.prototype.setVolume = function (index, volume) {
      this.volume[index] = volume & 0xf;
    };

    Ayumi.prototype.setEnvelope = function (period) {
      period &= 0xffff;
      this.envelopePeriod = (period === 0 ? 1 : 0) | period;
    };

    // Writing the shape restarts the envelope, as on the chip.
    Ayumi.prototype.setEnvelopeShape = function (shape) {
      this.envelopeShape = shape & 0xf;
      this.envelopeCounter = 0;
      this.envelopeSegment = 0;
      this._resetSegment();
    };

    Ayumi.prototype._resetSegment = function () {
      var action = ENVELOPES[this.envelopeShape][this.envelopeSegment];
      this.envelope = (action === SLIDE_DOWN || action === HOLD_TOP) ? 31 : 0;
    };

    Ayumi.prototype._updateMixer = function () {
      // noise
      this.noiseCounter += 1;
      if (this.noiseCounter >= (this.noisePeriod << 1)) {
        this.noiseCounter = 0;
        var bit0x3 = (this.noise ^ (this.noise >> 3)) & 1;
        this.noise = (this.noise >> 1) | (bit0x3 << 16);
      }
      var noise = this.noise & 1;

      // envelope
      this.envelopeCounter += 1;
      if (this.envelopeCounter >= this.envelopePeriod) {
        this.envelopeCounter = 0;
        var action = ENVELOPES[this.envelopeShape][this.envelopeSegment];
        if (action === SLIDE_UP) {
          this.envelope += 1;
          if (this.envelope > 31) { this.envelopeSegment ^= 1; this._resetSegment(); }
        } else if (action === SLIDE_DOWN) {
          this.envelope -= 1;
          if (this.envelope < 0) { this.envelopeSegment ^= 1; this._resetSegment(); }
        }
      }
      var envelope = this.envelope;

      var left = 0;
      var right = 0;
      var dac = this.dacTable;
      for (var i = 0; i < TONE_CHANNELS; i++) {
        this.toneCounter[i] += 1;
        if (this.toneCounter[i] >= this.tonePeriod[i]) {
          this.toneCounter[i] = 0;
          this.tone[i] ^= 1;
        }
        var out = (this.tone[i] | this.tOff[i]) & (noise | this.nOff[i]);
        out *= this.eOn[i] ? envelope : this.volume[i] * 2 + 1;
        left += dac[out] * this.panLeft[i];
        right += dac[out] * this.panRight[i];
      }
      this.left = left;
      this.right = right;
    };

    function decimate(x, base) {
      // Summed in the original's order (outer taps first, centre last), so
      // the result matches it to the last bit.
      var y = 0;
      for (var t = 0; t < TAP_COUNT; t++) {
        var k = TAP_INDEX[t];
        y += TAP_WEIGHT[t] * (x[base + k] + x[base + 192 - k]);
      }
      y += FIR_CENTRE * x[base + 96];
      x.copyWithin(base + FIR_SIZE - DECIMATE_FACTOR, base, base + DECIMATE_FACTOR);
      return y;
    }

    // Makes the next output sample; read it from .left and .right.
    Ayumi.prototype.processSample = function () {
      var cLeft = this.cLeft, yLeft = this.yLeft, cRight = this.cRight, yRight = this.yRight;
      var base = FIR_SIZE - this.firIndex * DECIMATE_FACTOR;
      var firLeft = this.firLeft, firRight = this.firRight;
      var y1;
      this.firIndex = (this.firIndex + 1) % (FIR_SIZE / DECIMATE_FACTOR - 1);
      for (var i = DECIMATE_FACTOR - 1; i >= 0; i--) {
        this.x += this.step;
        if (this.x >= 1) {
          this.x -= 1;
          yLeft[0] = yLeft[1]; yLeft[1] = yLeft[2]; yLeft[2] = yLeft[3];
          yRight[0] = yRight[1]; yRight[1] = yRight[2]; yRight[2] = yRight[3];
          this._updateMixer();
          yLeft[3] = this.left;
          yRight[3] = this.right;
          y1 = yLeft[2] - yLeft[0];
          cLeft[0] = 0.5 * yLeft[1] + 0.25 * (yLeft[0] + yLeft[2]);
          cLeft[1] = 0.5 * y1;
          cLeft[2] = 0.25 * (yLeft[3] - yLeft[1] - y1);
          y1 = yRight[2] - yRight[0];
          cRight[0] = 0.5 * yRight[1] + 0.25 * (yRight[0] + yRight[2]);
          cRight[1] = 0.5 * y1;
          cRight[2] = 0.25 * (yRight[3] - yRight[1] - y1);
        }
        firLeft[base + i] = (cLeft[2] * this.x + cLeft[1]) * this.x + cLeft[0];
        firRight[base + i] = (cRight[2] * this.x + cRight[1]) * this.x + cRight[0];
      }
      this.left = decimate(firLeft, base);
      this.right = decimate(firRight, base);
    };

    // Takes away the steady offset the chip's one-sided output carries.
    Ayumi.prototype.removeDc = function () {
      var i = this.dcIndex;
      this.dcSumLeft += -this.dcDelayLeft[i] + this.left;
      this.dcDelayLeft[i] = this.left;
      this.left = this.left - this.dcSumLeft / DC_FILTER_SIZE;
      this.dcSumRight += -this.dcDelayRight[i] + this.right;
      this.dcDelayRight[i] = this.right;
      this.right = this.right - this.dcSumRight / DC_FILTER_SIZE;
      this.dcIndex = (this.dcIndex + 1) & (DC_FILTER_SIZE - 1);
    };

    // ---- added to the port: the chip's 14 registers, and whole buffers ----

    // Applies one frame of register values (R0..R13). R13 = 0xFF means "do
    // not write the envelope shape", so the envelope is not restarted.
    Ayumi.prototype.setRegisters = function (r) {
      this.setTone(0, r[0] | (r[1] << 8));
      this.setTone(1, r[2] | (r[3] << 8));
      this.setTone(2, r[4] | (r[5] << 8));
      this.setNoise(r[6]);
      for (var i = 0; i < TONE_CHANNELS; i++) {
        this.setMixer(i, (r[7] >> i) & 1, (r[7] >> (i + 3)) & 1, r[8 + i] & 0x10);
        this.setVolume(i, r[8 + i]);
      }
      this.setEnvelope(r[11] | (r[12] << 8));
      if (r[13] !== 0xff) this.setEnvelopeShape(r[13]);
    };

    // Fills outLeft and outRight from `offset` for `count` samples, with the
    // steady offset removed.
    Ayumi.prototype.process = function (outLeft, outRight, count, offset) {
      var start = offset || 0;
      for (var n = 0; n < count; n++) {
        this.processSample();
        this.removeDc();
        outLeft[start + n] = this.left;
        if (outRight) outRight[start + n] = this.right;
      }
    };

    // ---- added to the port: playing register frames in time ----
    //
    // FrameMixer turns lists of register frames into samples. It is the one
    // piece of code that decides when each frame takes effect, so offline
    // rendering, the audio thread and the fallback all give the same samples.
    //
    // options: { clock, chipClocks: [Hz, ...] (a clock for each chip; one
    //            left out takes clock), sampleRate, chipTypes: [chip id, ...],
    //            levels: { left: [a, b, c], right: [a, b, c] }, gain,
    //            chipLevels: [levels, ...] (each chip's, where the chips
    //            differ in stereo layout; one left out takes levels),
    //            lowPassHz }
    // lowPassHz is the machine's output stage (machines.js): a first-order
    // low-pass after the mix, as the machine's own output rounds the top
    // end; 0 or left out, none. A first-order low-pass only averages what
    // goes in, so it never goes past it and the headroom guarantee holds.
    function FrameMixer(options) {
      var o = options;
      this.options = o;
      this.sampleRate = o.sampleRate;
      this.gain = o.gain;
      this.lowPassStep = o.lowPassHz > 0 ? -Math.expm1(-2 * Math.PI * o.lowPassHz / o.sampleRate) : 1;
      this.lowLeft = 0;
      this.lowRight = 0;
      this.chips = this._newChips();
      this.chipFrames = null;
      this.rate = 0;
      this.loopFrom = -1;
      this.playing = false;
      this.frameIndex = 0;      // which frame of the list is sounding next
      this.framesStarted = 0;   // frames begun since play started (keeps counting through loops)
      this.samplesPlayed = 0;   // samples made since play started
      this.nextBoundary = 0;    // sample at which the next frame begins
      this.ended = false;       // set when a song without a loop reaches its end
      this.listen = null;       // the listening mask (mute and solo), or null
      this.generation = 0;      // which list of frames is playing: the page's number for its last play or replace
      this.heard = [];          // one frame list for each chip, for the mask to write into
    }

    // All sound off: no tone, no noise, volume 0, envelope untouched.
    var SILENT_FRAME = [0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0, 0xff];

    // ---- the listening mask: mute and solo while working (EDT-004) ----
    //
    // mask: { mute: [..], solo: [..] } with one flag for each channel of
    // every chip (chip 0 is 0 to 2, chip 1 is 3 to 5), and muteNoise,
    // soloNoise, muteEnvelope, soloEnvelope. Writes the frame as it is to
    // be heard into `out` (14 values) and returns it; `r` is not changed.
    // When anything is on solo, a channel is heard if it is on solo itself,
    // or uses the hardware envelope while the envelope is on solo (its
    // whole sound), or uses noise while the noise is on solo (its noise
    // only, without its tone). Mute always wins over solo.
    function listenFrame(r, mask, chipIndex, out) {
      for (var k = 0; k < 14; k++) out[k] = r[k];
      var anySolo = !!(mask.soloNoise || mask.soloEnvelope);
      for (var s = 0; s < mask.solo.length && !anySolo; s++) if (mask.solo[s]) anySolo = true;
      var mixer = r[7];
      for (var i = 0; i < TONE_CHANNELS; i++) {
        var c = chipIndex * TONE_CHANNELS + i;
        var onEnvelope = (r[8 + i] & 0x10) !== 0;
        var toneBit = 1 << i;
        var noiseBit = 1 << (i + 3);
        var hadSound = (mixer & toneBit) === 0 || (mixer & noiseBit) === 0;
        var silent = !!mask.mute[c] || (mask.muteEnvelope && onEnvelope);
        if (anySolo && !silent) {
          var whole = !!mask.solo[c] || (mask.soloEnvelope && onEnvelope);
          var noiseOnly = !whole && mask.soloNoise && (mixer & noiseBit) === 0;
          if (!whole && !noiseOnly) silent = true;
          else if (noiseOnly) mixer |= toneBit;
        }
        if (!silent && mask.muteNoise) mixer |= noiseBit;
        // A channel left with neither tone nor noise would only hold a
        // steady level: silence it outright.
        if (!silent && hadSound && (mixer & toneBit) !== 0 && (mixer & noiseBit) !== 0) silent = true;
        if (silent) out[8 + i] = 0;
      }
      out[7] = mixer;
      return out;
    }

    FrameMixer.prototype.silence = function () {
      for (var c = 0; c < this.chips.length; c++) this.chips[c].setRegisters(SILENT_FRAME);
    };

    // chipFrames: one list of register frames per chip, all the same length.
    // rate: frames a second. loopFrom: frame to go back to after the last, or
    // -1 to stop at the end.
    FrameMixer.prototype._newChips = function () {
      var o = this.options;
      return o.chipTypes.map(function (type, c) {
        var clock = o.chipClocks && o.chipClocks[c] !== undefined ? o.chipClocks[c] : o.clock;
        var chip = new Ayumi({ clock: clock, sampleRate: o.sampleRate, type: type });
        var levels = o.chipLevels && o.chipLevels[c] ? o.chipLevels[c] : o.levels;
        for (var i = 0; i < TONE_CHANNELS; i++) chip.setLevels(i, levels.left[i], levels.right[i]);
        return chip;
      });
    };

    // startAt: the frame to begin at (a new player taking over at the place
    // the music had reached); 0 or left out, the first.
    FrameMixer.prototype.play = function (chipFrames, rate, loopFrom, startAt) {
      // Every song starts from chips in their power-on state, so a song
      // gives the same samples however and whenever it is started: live,
      // after other sounds, or rendered offline.
      this.chips = this._newChips();
      this.lowLeft = 0;
      this.lowRight = 0;
      this.chipFrames = chipFrames;
      this.rate = rate;
      this.loopFrom = loopFrom === undefined ? -1 : loopFrom;
      this.frameIndex = startAt > 0 ? startAt : 0;
      this.framesStarted = 0;
      this.samplesPlayed = 0;
      this.nextBoundary = 0;
      this.ended = false;
      this.playing = chipFrames.length > 0 && chipFrames[0].length > 0;
    };

    // New frames for the song that is playing, changed while it plays
    // (UIX-024). The chips, the timing and the count of frames played carry
    // on: map[i] is the frame of the new list that sounds where frame i of
    // the old list would have sounded next (map[old length]: the end), so
    // the music keeps its place to the frame whenever the frames arrive.
    // Nothing happens when nothing plays: a song that has ended stays ended.
    FrameMixer.prototype.replace = function (chipFrames, loopFrom, map) {
      if (!this.playing || !this.chipFrames || chipFrames.length !== this.chipFrames.length) return;
      var next = this.frameIndex < map.length ? map[this.frameIndex] : chipFrames[0].length;
      this.chipFrames = chipFrames;
      this.loopFrom = loopFrom === undefined ? -1 : loopFrom;
      this.frameIndex = next >= 0 ? next : chipFrames[0].length;
    };

    FrameMixer.prototype.stop = function () {
      this.playing = false;
      this.silence();
    };

    // Sets one chip's registers at once, outside any song (to hear a note or
    // a sound while editing).
    FrameMixer.prototype.setRegisters = function (chipIndex, registers) {
      this.chips[chipIndex].setRegisters(registers);
    };

    // One message from the page: the same commands whether the mixer
    // is running on the audio thread or in the page.
    FrameMixer.prototype.command = function (m) {
      if (m.gen !== undefined && (m.type === 'play' || m.type === 'replace')) this.generation = m.gen;
      if (m.type === 'play') this.play(m.chipFrames, m.rate, m.loopFrom, m.startAt);
      else if (m.type === 'replace') this.replace(m.chipFrames, m.loopFrom, m.map);
      else if (m.type === 'stop') this.stop();
      else if (m.type === 'registers') this.setRegisters(m.chip || 0, m.registers);
      else if (m.type === 'listen') this.listen = m.mask || null;
    };

    FrameMixer.prototype._beginFrame = function () {
      var length = this.chipFrames[0].length;
      if (this.frameIndex >= length) {
        if (this.loopFrom >= 0 && this.loopFrom < length) {
          this.frameIndex = this.loopFrom;
        } else {
          this.playing = false;
          this.ended = true;
          this.silence();
          return;
        }
      }
      for (var c = 0; c < this.chips.length; c++) {
        var r = this.chipFrames[c][this.frameIndex];
        if (this.listen) r = listenFrame(r, this.listen, c, this.heard[c] || (this.heard[c] = new Array(14)));
        this.chips[c].setRegisters(r);
      }
      this.frameIndex += 1;
      this.framesStarted += 1;
      // Placed from the start of play, not added up, so it never drifts.
      this.nextBoundary = Math.round(this.framesStarted * this.sampleRate / this.rate);
    };

    // Fills left (and right, if given) from `offset` for `count` samples.
    FrameMixer.prototype.render = function (left, right, count, offset) {
      var start = offset || 0;
      var chips = this.chips;
      var gain = this.gain;
      var step = this.lowPassStep;
      for (var n = 0; n < count; n++) {
        while (this.playing && this.samplesPlayed >= this.nextBoundary) this._beginFrame();
        var l = 0;
        var r = 0;
        for (var k = 0; k < chips.length; k++) {
          chips[k].processSample();
          chips[k].removeDc();
          l += chips[k].left;
          r += chips[k].right;
        }
        if (step < 1) {
          this.lowLeft += step * (l * gain - this.lowLeft);
          this.lowRight += step * (r * gain - this.lowRight);
          left[start + n] = this.lowLeft;
          if (right) right[start + n] = this.lowRight;
        } else {
          left[start + n] = l * gain;
          if (right) right[start + n] = r * gain;
        }
        if (this.playing) this.samplesPlayed += 1;
      }
    };

    // The most the decimation filter can magnify its input: the sum of the
    // sizes of all 192 taps. (The filter rings on sharp edges, so its output
    // can go beyond the range of what goes in.)
    var filterAbsSum = FIR_CENTRE;
    for (var t = 1; t < 96; t++) filterAbsSum += 2 * Math.abs(FIR_HALF[t]);

    return { Ayumi: Ayumi, FrameMixer: FrameMixer, listenFrame: listenFrame, FILTER_ABS_SUM: filterAbsSum, DC_FILTER_SIZE: DC_FILTER_SIZE,
      FILTER_TAPS: { index: TAP_INDEX, weight: TAP_WEIGHT } };
  }

  // What the chip code needs from the chip table: the level table of each
  // chip the engine plays, and the reference chip.
  var chips = App.core.chips;
  var spec = { levels: chips.levelTables(), reference: chips.reference().id };
  engine.chipCode = chipCode;
  engine.chipSpec = spec;
  // The same code as text, for starting it on the audio thread.
  engine.chipCodeText = '(' + chipCode.toString() + ')(' + JSON.stringify(spec) + ')';
  var made = chipCode(spec);
  engine.Ayumi = made.Ayumi;
  engine.FrameMixer = made.FrameMixer;
  engine.listenFrame = made.listenFrame;
  engine.FILTER_ABS_SUM = made.FILTER_ABS_SUM;
  engine.FILTER_TAPS = made.FILTER_TAPS;
  engine.DC_FILTER_SIZE = made.DC_FILTER_SIZE;
})();
