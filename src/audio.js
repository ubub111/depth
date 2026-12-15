// Procedural sound: everything is synthesised with Web Audio, there are no audio files.
// Starts only after the visitor switches the sound on.

export class Soundscape {
  constructor() {
    this.ctx = null;
    this.on = false;
    this.nextWhale = 0;
    this.nextCreak = 0;
    this.nextBubble = 0;
    this.depth = 0;
  }

  build() {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.master = master;

    // a long, slow rumble: brown noise through a low-pass
    const seconds = 6;
    const buffer = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.5;
      }
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    this.lowpass = ctx.createBiquadFilter();
    this.lowpass.type = 'lowpass';
    this.lowpass.frequency.value = 300;
    this.lowpass.Q.value = 0.4;
    this.rumble = ctx.createGain();
    this.rumble.gain.value = 0.5;
    source.connect(this.lowpass).connect(this.rumble).connect(master);
    source.start();

    // a breathing swell on the rumble
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.18;
    lfo.connect(lfoGain).connect(this.rumble.gain);
    lfo.start();

    // an echo: events go in here and come back from far away
    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.41;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.45;
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    delay.connect(feedback).connect(delay);
    delay.connect(wet).connect(master);
    this.bus = ctx.createGain();
    this.bus.gain.value = 1;
    this.bus.connect(master);
    this.bus.connect(delay);
  }

  async enable() {
    if (!this.ctx) this.build();
    try {
      await this.ctx.resume();
    } catch {
      this.on = false;
      return false;
    }
    this.on = true;
    this.master.gain.setTargetAtTime(0.9, this.ctx.currentTime, 0.6);
    this.whale();
    return true;
  }

  disable() {
    this.on = false;
    if (this.ctx) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
  }

  tone({ frequency, end, duration, gain, type = 'sine', vibrato = 0, vibratoRate = 5, attack = 0.05, when = 0 }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + duration);
    if (vibrato) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = vibratoRate;
      const depth = ctx.createGain();
      depth.gain.value = vibrato;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + duration + 0.1);
    }
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(env).connect(this.bus);
    osc.start(t);
    osc.stop(t + duration + 0.1);
  }

  // a whale: a slow moan that bends down, then up again
  whale() {
    if (!this.on) return;
    this.tone({ frequency: 180, end: 620, duration: 1.6, gain: 0.11, vibrato: 9, vibratoRate: 4.5, attack: 0.5 });
    this.tone({ frequency: 620, end: 140, duration: 2.4, gain: 0.09, vibrato: 6, vibratoRate: 3.2, attack: 0.1, when: 1.5 });
  }

  // sonar
  ping() {
    this.tone({ frequency: 1240, end: 1180, duration: 1.1, gain: 0.12, attack: 0.005 });
  }

  // the hull complains about the pressure
  creak() {
    const base = 160 + Math.random() * 420;
    this.tone({ frequency: base, end: base * (0.6 + Math.random() * 0.3), duration: 0.25 + Math.random() * 0.3, gain: 0.05, type: 'triangle', attack: 0.01 });
  }

  bubble() {
    const base = 500 + Math.random() * 700;
    this.tone({ frequency: base, end: base * 2.1, duration: 0.07 + Math.random() * 0.05, gain: 0.025, attack: 0.005 });
  }

  // called every frame: tunes the rumble to the depth and schedules events
  update(depth, time) {
    if (!this.ctx) return;
    this.depth = depth;
    const now = this.ctx.currentTime;
    this.lowpass.frequency.setTargetAtTime(420 - Math.min(1, depth / 6000) * 300, now, 0.5);
    this.rumble.gain.setTargetAtTime(0.35 + Math.min(1, depth / 4000) * 0.35, now, 0.5);
    if (!this.on) return;
    if (depth < 90 && time > this.nextBubble) {
      for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) this.bubble();
      this.nextBubble = time + 1.5 + Math.random() * 5;
    }
    if (depth > 300 && depth < 1600 && time > this.nextWhale) {
      this.whale();
      this.nextWhale = time + 16 + Math.random() * 18;
    }
    if (depth > 4800 && time > this.nextCreak) {
      this.creak();
      this.nextCreak = time + 3 + Math.random() * 7;
    }
  }
}
