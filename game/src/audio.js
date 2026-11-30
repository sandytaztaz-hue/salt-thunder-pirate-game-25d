// Sound: every effect is synthesized with WebAudio, no audio files.
// Cannon boom, splash, boarding bell, tide surge and the victory shanty chord.
export function createAudio() {
  let context = null;
  let enabled = true;
  let master = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.25;
      master.connect(context.destination);
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, seconds, type, volume, slideTo) {
    if (!enabled) return;
    const ctx = ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(ctx.currentTime + seconds);
  }

  function noise(seconds, volume, lowpass) {
    if (!enabled) return;
    const ctx = ensure();
    if (!ctx) return;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
  }

  return {
    get enabled() {
      return enabled;
    },
    toggle() {
      enabled = !enabled;
      return enabled;
    },
    unlock() {
      ensure();
      if (context && context.state === 'suspended') context.resume();
    },
    boom() {
      noise(0.5, 0.9, 320);
      tone(70, 0.4, 'sine', 0.8, 38);
    },
    splash() {
      noise(0.35, 0.5, 900);
    },
    hit() {
      tone(180, 0.15, 'square', 0.3, 90);
      noise(0.2, 0.4, 1200);
    },
    bell() {
      tone(880, 0.5, 'sine', 0.4);
      tone(1320, 0.4, 'sine', 0.25);
    },
    surge() {
      noise(1.1, 0.6, 500);
      tone(55, 1.0, 'sine', 0.7, 110);
    },
    victory() {
      [523, 659, 784, 1046].forEach((freq, index) => {
        setTimeout(() => tone(freq, 0.5, 'triangle', 0.4), index * 160);
      });
    },
  };
}
