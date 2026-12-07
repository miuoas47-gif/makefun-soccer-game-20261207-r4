// Lantern League Soccer — synthesised sound, no audio files.
// One clear job: whistle, kick, bounce and crowd noise from the Web Audio API.

export function createSoundBank() {
  let ctx = null;
  let muted = false;
  let cheerNodes = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function tone(freq, dur, type, gain, slideTo) {
    const c = ensure();
    if (!c || muted) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, gain, filterFreq, swell) {
    const c = ensure();
    if (!c || muted) return;
    const t = c.currentTime;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(gain, t + swell);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(g).connect(c.destination);
    src.start(t);
    src.stop(t + dur);
    return { src, g };
  }

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (muted && cheerNodes) {
        try { cheerNodes.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); } catch { /* no audio */ }
        cheerNodes = null;
      }
      return muted;
    },
    click() {
      tone(660, 0.07, 'triangle', 0.12);
    },
    kick(power) {
      tone(150 + power * 60, 0.12, 'sine', 0.35, 55);
      noise(0.06, 0.1, 900, 0.01);
    },
    bounce() {
      tone(220, 0.05, 'sine', 0.08, 140);
    },
    pass() {
      tone(420, 0.08, 'triangle', 0.14, 300);
    },
    whistle(blasts) {
      const c = ensure();
      if (!c || muted) return;
      // A pea whistle: two detuned squares through a bandpass.
      for (let b = 0; b < blasts; b++) {
        const start = c.currentTime + b * 0.45;
        const dur = b === blasts - 1 ? 0.55 : 0.28;
        [2180, 2310].forEach((f) => {
          const osc = c.createOscillator();
          osc.type = 'square';
          osc.frequency.value = f;
          const bp = c.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 2250;
          bp.Q.value = 6;
          const g = c.createGain();
          g.gain.setValueAtTime(0.0001, start);
          g.gain.linearRampToValueAtTime(0.05, start + 0.03);
          g.gain.setValueAtTime(0.05, start + dur - 0.06);
          g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
          osc.connect(bp).connect(g).connect(c.destination);
          osc.start(start);
          osc.stop(start + dur + 0.02);
        });
      }
    },
    cheer(big) {
      noise(big ? 2.6 : 1.4, big ? 0.5 : 0.28, 1100, 0.12);
      tone(392, 0.5, 'triangle', 0.06, 523);
    },
    startCrowd() {
      const c = ensure();
      if (!c || muted || cheerNodes) return;
      // A low bed of crowd murmur under the match.
      const len = c.sampleRate * 2;
      const buffer = c.createBuffer(1, len, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
      const src = c.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      const g = c.createGain();
      g.gain.value = 0.045;
      src.connect(filter).connect(g).connect(c.destination);
      src.start();
      cheerNodes = { src, g };
    },
  };
}
