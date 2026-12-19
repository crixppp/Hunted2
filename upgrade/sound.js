// This experience owns its audio and haptics; it never imports the game controllers.
export class RevealSound {
  constructor(music) {
    this.music = music;
    this.context = null;
    this.nodes = new Set();
    this.lastHaptic = -Infinity;
    music.muted = false;
    music.volume = 1;
  }

  activate() {
    // Both calls happen in the Enter gesture, before awaiting network or animation.
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) this.music.volume = 0.48;
      if (Context && !this.context) {
        this.context = new Context();
        const ctx = this.context;
        this.master = ctx.createGain();
        this.master.gain.value = 0.85;
        this.compressor = ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -10;
        this.compressor.ratio.value = 6;
        this.master.connect(this.compressor);
        this.compressor.connect(ctx.destination);
        this.musicGain = ctx.createGain();
        this.musicGain.gain.value = 0.001;
        this.source = ctx.createMediaElementSource(this.music);
        this.source.connect(this.musicGain);
        this.musicGain.connect(this.master);
        this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      const resumed = this.context?.resume() || Promise.resolve();
      const played = this.music.play();
      return Promise.allSettled([resumed, played]).then((results) => {
        if (this.context?.state === 'running' && this.musicGain) {
          const now = this.context.currentTime;
          this.musicGain.gain.cancelScheduledValues(now);
          this.musicGain.gain.setValueAtTime(0.001, now);
          this.musicGain.gain.linearRampToValueAtTime(0.48, now + 1.2);
        }
        return (
          results[1].status === 'fulfilled' && (!this.context || this.context.state === 'running')
        );
      });
    } catch {
      // Plain media playback remains usable if Web Audio is unavailable.
      this.music.volume = 0.48;
      return this.music
        .play()
        .then(() => true)
        .catch(() => false);
    }
  }

  haptic(pattern) {
    if (!navigator.vibrate || performance.now() - this.lastHaptic < 180) return;
    this.lastHaptic = performance.now();
    try {
      navigator.vibrate(pattern);
    } catch {
      /* Device support varies. */
    }
  }

  track(node) {
    this.nodes.add(node);
    node.onended = () => {
      this.nodes.delete(node);
      node.disconnect();
    };
    return node;
  }

  tone(frequency, end, duration = 0.15, volume = 0.1, delay = 0, pan = 0) {
    if (this.context?.state !== 'running') return;
    const ctx = this.context,
      at = ctx.currentTime + delay;
    const oscillator = this.track(ctx.createOscillator()),
      gain = ctx.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(frequency, at);
    oscillator.frequency.exponentialRampToValueAtTime(end, at + duration);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    oscillator.connect(gain);
    if (ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      gain.connect(panner);
      panner.connect(this.master);
      oscillator.addEventListener('ended', () => {
        gain.disconnect();
        panner.disconnect();
      });
    } else {
      gain.connect(this.master);
      oscillator.addEventListener('ended', () => gain.disconnect());
    }
    oscillator.start(at);
    oscillator.stop(at + duration + 0.03);
  }

  sweep(duration = 0.7, volume = 0.09, reverse = false) {
    if (this.context?.state !== 'running') return;
    const ctx = this.context,
      at = ctx.currentTime;
    const source = this.track(ctx.createBufferSource());
    source.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.65;
    filter.frequency.setValueAtTime(reverse ? 3500 : 180, at);
    filter.frequency.exponentialRampToValueAtTime(reverse ? 180 : 3500, at + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + duration * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.addEventListener('ended', () => {
      filter.disconnect();
      gain.disconnect();
    });
    source.start(at);
    source.stop(at + duration);
  }

  duck() {
    if (!this.musicGain || this.context?.state !== 'running') return;
    const at = this.context.currentTime,
      gain = this.musicGain.gain;
    gain.cancelScheduledValues(at);
    gain.setValueAtTime(gain.value, at);
    gain.linearRampToValueAtTime(0.28, at + 0.08);
    gain.linearRampToValueAtTime(0.48, at + 1.4);
  }

  cue(kind) {
    switch (kind) {
      case 'enter':
        this.tone(160, 70, 0.45, 0.12);
        this.tone(1100, 700, 0.06, 0.07);
        this.haptic([40, 40, 75]);
        break;
      case 'build':
        this.sweep(0.95, 0.1);
        break;
      case 'reveal':
        this.duck();
        this.tone(80, 34, 0.75, 0.22);
        this.sweep(0.6, 0.12, true);
        [220, 330, 440].forEach((note, i) => this.tone(note, note * 0.85, 0.6, 0.075, i * 0.1));
        this.haptic([60, 35, 140]);
        break;
      case 'transition':
        this.sweep(0.28, 0.035);
        break;
      case 'tick':
        this.tone(1300, 850, 0.045, 0.055);
        this.haptic(20);
        break;
      case 'connect':
        this.tone(660, 660, 0.18, 0.09, 0, -0.7);
        this.tone(880, 880, 0.22, 0.09, 0.13, 0.7);
        this.haptic([45, 65, 45]);
        break;
      case 'hunt':
        this.tone(440, 330, 0.22, 0.085);
        this.haptic([60, 80, 60]);
        break;
      case 'cue':
        this.tone(880, 620, 0.18, 0.09);
        this.tone(660, 480, 0.18, 0.07, 0.1);
        this.haptic(70);
        break;
      case 'recover':
        this.sweep(0.22, 0.045);
        this.tone(520, 780, 0.2, 0.07);
        break;
      case 'panic':
        this.duck();
        this.tone(90, 55, 0.2, 0.13);
        this.tone(70, 45, 0.25, 0.12, 0.24);
        this.haptic([140, 80, 140, 80, 240]);
        break;
      case 'finish':
        [330, 440, 660].forEach((note, i) => this.tone(note, note, 0.55, 0.08, i * 0.11));
        this.haptic([60, 60, 120]);
        break;
      default:
        this.tone(900, 600, 0.06, 0.045);
    }
  }

  suspend() {
    this.music.pause();
    for (const node of this.nodes) {
      try {
        node.stop();
      } catch {}
    }
    this.nodes.clear();
    this.context?.suspend().catch(() => {});
    if (navigator.vibrate) {
      try {
        navigator.vibrate(0);
      } catch {}
    }
  }
}
