/** All sound is synthesised, so there are no audio files to load. */
export class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private space!: GainNode;
  private wind!: GainNode;
  private windF!: BiquadFilterNode;
  private hiss!: GainNode;
  private rumble!: GainNode;
  private rain!: GainNode;
  private lungs!: GainNode;
  private lungsF!: BiquadFilterNode;
  private noise!: AudioBuffer;
  on = true;
  /** The hum of empty space. */ hum = true;

  start() {
    if (this.ctx) return void this.ctx.resume();
    const c = (this.ctx = new AudioContext());
    this.out = c.createGain();
    this.out.gain.value = this.on ? 0.7 : 0;
    this.out.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
    const d = this.noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) {
      b = b * 0.97 + (Math.random() * 2 - 1) * 0.12;
      d[i] = b;
    }

    this.space = c.createGain();
    this.space.gain.value = 0;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    lp.connect(this.space);
    this.space.connect(this.out);
    [55, 82.41, 110, 164.81, 246.94].forEach((f, i) => {
      const o = c.createOscillator(),
        g = c.createGain(),
        l = c.createOscillator(),
        lg = c.createGain();
      o.type = i % 2 ? 'sine' : 'triangle';
      o.frequency.value = f;
      o.detune.value = (i - 2) * 4;
      g.gain.value = 0.05 / (1 + i * 0.5);
      l.frequency.value = 0.03 + i * 0.017;
      lg.gain.value = g.gain.value * 0.8;
      l.connect(lg).connect(g.gain);
      o.connect(g).connect(lp);
      o.start();
      l.start();
    });
    const loop = (type: BiquadFilterType, f: number, q: number) => {
      const s = c.createBufferSource(),
        bq = c.createBiquadFilter(),
        g = c.createGain();
      s.buffer = this.noise;
      s.loop = true;
      bq.type = type;
      bq.frequency.value = f;
      bq.Q.value = q;
      g.gain.value = 0;
      s.connect(bq).connect(g).connect(this.out);
      s.start();
      return [g, bq] as const;
    };
    [this.wind, this.windF] = loop('bandpass', 210, 0.7);
    [this.hiss] = loop('highpass', 1900, 0.3);
    [this.rumble] = loop('lowpass', 130, 0.4);
    [this.rain] = loop('highpass', 3200, 0.2);
    [this.lungs, this.lungsF] = loop('bandpass', 700, 1.1);
  }

  toggle(on: boolean) {
    this.on = on;
    if (this.ctx) this.out.gain.setTargetAtTime(on ? 0.7 : 0, this.ctx.currentTime, 0.15);
  }

  /** air: 0 in space, 1 in an atmosphere. gale, fall, rain: 0..1 */
  mood(
    o: {
      air: number;
      gale: number;
      fall: number;
      rain: number;
      breath?: number;
      jungle?: number;
      night?: number;
    },
    time: number,
  ) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime,
      gust = 0.6 + 0.4 * Math.sin(time * 0.7) * Math.sin(time * 0.31 + 1);
    this.space.gain.setTargetAtTime(this.hum ? 0.8 * (1 - o.air * 0.75) : 0, t, this.hum ? 0.8 : 0.15);
    this.wind.gain.setTargetAtTime(o.air * (0.18 + o.gale * 1.5 + o.fall * 0.9) * gust, t, 0.3);
    this.windF.frequency.setTargetAtTime(170 + o.gale * 260 + o.fall * 420 + gust * 120, t, 0.4);
    this.hiss.gain.setTargetAtTime(o.air * o.gale * 0.5 * gust, t, 0.3);
    this.rumble.gain.setTargetAtTime(o.fall * 2.6, t, 0.25);
    this.rain.gain.setTargetAtTime(o.rain * 0.85, t, 0.6);
    this.life((o.jungle ?? 0) * (1 - o.rain * 0.6), o.night ?? 0, t);
    {
      const s = Math.sin(time * 1.35),
        b = (o.breath ?? 0) * Math.max(0, Math.abs(s) - 0.25) * (s > 0 ? 0.5 : 0.36);
      this.lungs.gain.setTargetAtTime(b, t, 0.12);
      this.lungsF.frequency.setTargetAtTime(s > 0 ? 620 : 980, t, 0.15);
    } // your own breath inside the helmet
  }

  private bugs: GainNode[] = [];
  private nextCall = 0;
  /** Insects all the time, birds by day, frogs and crickets by night. */
  private life(k: number, night: number, t: number) {
    const c = this.ctx!;
    if (!this.bugs.length) {
      if (k <= 0) return;
      for (const [f, r, q] of [
        [5200, 17, 0],
        [6900, 23, 0],
        [4100, 41, 1],
        [2900, 9, 1],
      ]) {
        const s = c.createBufferSource(),
          b = c.createBiquadFilter(),
          am = c.createGain(),
          l = c.createOscillator(),
          lg = c.createGain(),
          g = c.createGain();
        s.buffer = this.noise;
        s.loop = true;
        s.playbackRate.value = 3;
        b.type = 'bandpass';
        b.frequency.value = f;
        b.Q.value = 26;
        am.gain.value = 0.5;
        l.type = q ? 'square' : 'sine';
        l.frequency.value = r;
        lg.gain.value = 0.5;
        g.gain.value = 0;
        l.connect(lg).connect(am.gain);
        s.connect(b).connect(am).connect(g).connect(this.out);
        s.start();
        l.start();
        this.bugs.push(g);
      }
    }
    this.bugs.forEach((g, i) =>
      g.gain.setTargetAtTime(
        k * (i < 2 ? 2.6 - night : 0.6 + night * 3.4) * (0.7 + 0.3 * Math.sin(t * (0.11 + i * 0.05) + i)),
        t,
        0.8,
      ),
    );
    if (k > 0 && this.on && t > this.nextCall) {
      this.nextCall = t + 0.6 + Math.random() * (night > 0.5 ? 1.6 : 3.2);
      if (night > 0.5) this.frog(k);
      else this.bird(k);
    }
  }
  private voice(k: number, make: (o: OscillatorNode, g: GainNode, t: number) => number) {
    const c = this.ctx!,
      o = c.createOscillator(),
      g = c.createGain(),
      p = c.createStereoPanner(),
      t = c.currentTime + 0.02;
    p.pan.value = Math.random() * 1.8 - 0.9;
    g.gain.value = 0;
    o.connect(g).connect(p).connect(this.out);
    const end = make(o, g, t);
    void k;
    o.start(t);
    o.stop(end + 0.1);
  }
  private bird(k: number) {
    const kind = Math.floor(Math.random() * 4),
      v = k * (0.012 + Math.random() * 0.03);
    this.voice(k, (o, g, t) => {
      const f = 1500 + Math.random() * 2300;
      let q = t;
      const n = kind === 0 ? 2 : kind === 1 ? 7 : kind === 2 ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const d = kind === 1 ? 0.07 : kind === 3 ? 0.85 : 0.2;
        o.frequency.setValueAtTime(f * (kind === 0 && i ? 0.72 : 1), q);
        o.frequency.exponentialRampToValueAtTime(f * (kind === 1 ? 1.35 : kind === 3 ? 1.9 : 0.86), q + d);
        g.gain.setValueAtTime(0, q);
        g.gain.linearRampToValueAtTime(v, q + d * 0.25);
        g.gain.linearRampToValueAtTime(0, q + d);
        q += d * 1.45;
      }
      return q;
    });
  }
  private frog(k: number) {
    const v = k * (0.015 + Math.random() * 0.03);
    this.voice(k, (o, g, t) => {
      o.type = 'triangle';
      const f = 260 + Math.random() * 700,
        n = 2 + Math.floor(Math.random() * 5);
      let q = t;
      for (let i = 0; i < n; i++) {
        o.frequency.setValueAtTime(f, q);
        o.frequency.linearRampToValueAtTime(f * 1.22, q + 0.09);
        g.gain.setValueAtTime(0, q);
        g.gain.linearRampToValueAtTime(v, q + 0.02);
        g.gain.linearRampToValueAtTime(0, q + 0.11);
        q += 0.19;
      }
      return q;
    });
  }

  private osc: OscillatorNode | null = null;
  private oscG!: GainNode;
  /** A single pure tone, for gravitational waves. */
  tone(freq: number, vol: number) {
    if (!this.ctx) return;
    const c = this.ctx;
    if (!this.osc) {
      if (vol <= 0) return;
      this.osc = c.createOscillator();
      this.oscG = c.createGain();
      this.oscG.gain.value = 0;
      this.osc.connect(this.oscG).connect(this.out);
      this.osc.start();
    }
    this.osc.frequency.setTargetAtTime(freq, c.currentTime, 0.03);
    this.oscG.gain.setTargetAtTime(vol, c.currentTime, 0.05);
  }

  /** Short sounds of the game, all made from noise and simple tones. */
  game(kind: 'hit' | 'boom' | 'shot' | 'near' | 'gate' | 'gift' | 'dash' | 'warn' | 'slow' | 'win' | 'tock') {
    if (!this.ctx || !this.on) return;
    const c = this.ctx,
      t = c.currentTime + 0.005;
    const burst = (type: BiquadFilterType, f0: number, f1: number, v: number, len: number, rate = 1) => {
      const s = c.createBufferSource(),
        f = c.createBiquadFilter(),
        g = c.createGain();
      s.buffer = this.noise;
      s.loop = true;
      s.playbackRate.value = rate;
      f.type = type;
      f.Q.value = 0.8;
      f.frequency.setValueAtTime(f0, t);
      f.frequency.exponentialRampToValueAtTime(f1, t + len);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, t + len);
      s.connect(f).connect(g).connect(this.out);
      s.start(t, Math.random() * 3);
      s.stop(t + len + 0.05);
    };
    const note = (type: OscillatorType, f0: number, f1: number, v: number, len: number, at = 0) => {
      const o = c.createOscillator(),
        g = c.createGain(),
        q = t + at;
      o.type = type;
      o.frequency.setValueAtTime(f0, q);
      o.frequency.exponentialRampToValueAtTime(f1, q + len);
      g.gain.setValueAtTime(0, q);
      g.gain.linearRampToValueAtTime(v, q + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, q + len);
      o.connect(g).connect(this.out);
      o.start(q);
      o.stop(q + len + 0.05);
    };
    if (kind === 'boom') {
      burst('lowpass', 900, 60, 2.2, 0.9, 0.7);
      note('sine', 92, 34, 0.35, 0.5);
    } else if (kind === 'hit') {
      burst('lowpass', 1800, 80, 3, 0.8);
      note('square', 210, 60, 0.12, 0.35);
      note('sine', 70, 30, 0.6, 0.6);
    } else if (kind === 'tock') {
      burst('bandpass', 2600, 700, 1.6, 0.09, 1.3);
      note('sine', 1320, 1180, 0.1, 0.35);
      note('sine', 236, 200, 0.22, 0.28);
    } else if (kind === 'shot') note('sawtooth', 1150, 190, 0.05, 0.13);
    else if (kind === 'near') burst('bandpass', 700, 2400, 0.9, 0.3, 1.6);
    else if (kind === 'dash') burst('bandpass', 2200, 300, 1.4, 0.45, 1.4);
    else if (kind === 'gate') [523, 659, 784].forEach((f, i) => note('triangle', f, f, 0.13, 0.32, i * 0.06));
    else if (kind === 'gift') [440, 880].forEach((f, i) => note('sine', f, f * 1.01, 0.17, 0.4, i * 0.09));
    else if (kind === 'slow') note('sine', 620, 110, 0.22, 0.9);
    else if (kind === 'warn') [0, 0.24].forEach((a) => note('square', 330, 320, 0.045, 0.16, a));
    else [392, 523, 659, 784, 1047].forEach((f, i) => note('triangle', f, f, 0.15, 0.6, i * 0.11));
  }

  thunder(delay: number) {
    if (!this.ctx || !this.on) return;
    const c = this.ctx,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain(),
      t = c.currentTime + delay,
      v = 2.6 / (1 + delay);
    s.buffer = this.noise;
    s.loop = true;
    s.playbackRate.value = 0.45;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(420, t);
    f.frequency.exponentialRampToValueAtTime(70, t + 2.6);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.06);
    g.gain.setTargetAtTime(v * 0.45, t + 0.1, 0.25);
    g.gain.setTargetAtTime(0, t + 0.9, 0.8);
    s.connect(f).connect(g).connect(this.out);
    s.start(t);
    s.stop(t + 5);
  }

  step(force: number) {
    if (!this.ctx || !this.on) return;
    const c = this.ctx,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain(),
      t = c.currentTime;
    s.buffer = this.noise;
    f.type = 'bandpass';
    f.frequency.value = 480 + Math.random() * 260;
    f.Q.value = 0.8;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.75 * force, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13 + force * 0.09);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random() * 3, 0.3);
  }
}
