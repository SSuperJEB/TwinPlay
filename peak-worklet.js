// Runs on the audio thread, so it hears everything even when the TwinPlay
// window is hidden behind other windows. Reports the loudest moment every 0.1 s.

class Peaks extends AudioWorkletProcessor {
  peak = 0;
  count = 0;

  process([input]) {
    for (const channel of input) {
      for (const sample of channel) this.peak = Math.max(this.peak, Math.abs(sample));
    }
    this.count += 128;
    if (this.count >= sampleRate / 10) {
      this.port.postMessage(this.peak);
      this.peak = this.count = 0;
    }
    return true;
  }
}

registerProcessor('peaks', Peaks);
