// Procedural sound, no audio files: every effect is a small WebAudio patch
// — a blip, a splash of filtered noise, a squeak — and rain is looped noise
// through a low-pass filter while it falls.
export function createAudio() {
  let ctx = null;
  let rainNodes = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, seconds, type, gain, slideTo) {
    const c = ensure();
    if (!c || muted) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(g).connect(c.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  function noise(seconds, filterFreq, gain, type = 'lowpass') {
    // White noise through a filter: a splash, a swing whoosh, a trap snap.
    const c = ensure();
    if (!c || muted) return;
    const t = c.currentTime;
    const len = Math.max(1, Math.floor(c.sampleRate * seconds));
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    src.connect(filter).connect(g).connect(c.destination);
    src.start(t);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (muted) this.setRain(false);
      return muted;
    },
    plant() { tone(180, 0.12, 'triangle', 0.18, 90); noise(0.08, 500, 0.1); },
    water() { noise(0.35, 1200, 0.16, 'bandpass'); tone(520, 0.2, 'sine', 0.05, 700); },
    harvest() { tone(660, 0.1, 'triangle', 0.16); tone(880, 0.16, 'triangle', 0.16); },
    pickup() { tone(440, 0.08, 'square', 0.08, 660); },
    build() { tone(140, 0.1, 'square', 0.14); tone(210, 0.12, 'square', 0.12, 160); },
    swing() { noise(0.12, 2400, 0.1, 'bandpass'); },
    hit() { tone(300, 0.1, 'sawtooth', 0.12, 140); },
    squeak() { tone(1400, 0.14, 'sine', 0.12, 900); tone(1700, 0.1, 'sine', 0.08, 1200); },
    bite() { tone(220, 0.18, 'sawtooth', 0.16, 90); },
    trap() { tone(900, 0.06, 'square', 0.16, 300); noise(0.08, 3000, 0.12, 'highpass'); },
    day() { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.14), i * 110)); },
    night() { [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'triangle', 0.12), i * 130)); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.15), i * 140)); },
    over() { [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.14), i * 160)); },
    setRain(on) {
      const c = ensure();
      if (!c) return;
      if (on && !rainNodes) {
        const len = c.sampleRate * 2;
        const buffer = c.createBuffer(1, len, c.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const src = c.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        const filter = c.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 900;
        const g = c.createGain();
        g.gain.value = muted ? 0 : 0.05;
        src.connect(filter).connect(g).connect(c.destination);
        src.start();
        rainNodes = { src, g };
      } else if (!on && rainNodes) {
        try { rainNodes.src.stop(); } catch { /* already stopped */ }
        rainNodes = null;
      }
    },
  };
}
