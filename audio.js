// Synthesized cues: no MP3 downloads, decode delays or overlapping media elements.
export class CueAudio {
  constructor() {
    this.context = null;
    this.ready = false;
  }
  async unlock() {
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return false;
      this.context ||= new Context();
      await this.context.resume();
      this.ready = this.context.state === 'running';
      return this.ready;
    } catch {
      this.ready = false;
      return false;
    }
  }
  play(kind = 'cue', volume = 0.7) {
    if (!this.context || this.context.state !== 'running') {
      this.ready = false;
      return false;
    }
    const ctx = this.context;
    const notes =
      kind === 'panic' ? [220, 165, 110] : kind === 'select' ? [440, 660, 880] : [880, 660];
    notes.forEach((frequency, i) => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = ctx.currentTime + i * 0.12;
      oscillator.type = kind === 'panic' ? 'sawtooth' : 'triangle';
      oscillator.frequency.setValueAtTime(frequency, at);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.7, at + 0.18);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(volume * 0.38, at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.24);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
    });
    return true;
  }
}
