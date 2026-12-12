// SPDX-License-Identifier: GPL-3.0-or-later
// Used only by the "separate file" route of the folder-run proof, to record
// whether a browser will start the audio thread from a file by name. The app
// never does this: it starts the audio thread from text it already holds.
class ProofTone extends AudioWorkletProcessor {
  constructor() {
    super();
    this.phase = 0;
    this.hz = 0;
    this.port.onmessage = (e) => {
      this.hz = e.data.hz;
      this.port.postMessage({ ready: true, sampleRate: sampleRate });
    };
  }
  process(inputs, outputs) {
    const out = outputs[0];
    const step = 2 * Math.PI * this.hz / sampleRate;
    for (let i = 0; i < out[0].length; i++) {
      const v = 0.25 * Math.sin(this.phase);
      this.phase += step;
      for (let c = 0; c < out.length; c++) out[c][i] = v;
    }
    return true;
  }
}
registerProcessor('proof-tone', ProofTone);
