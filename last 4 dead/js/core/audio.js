const MAX_VOICES = 56;

export class AudioSys {
  constructor() {
    this.ctx = null;
    this.vol = { master: 0.8, music: 0.55, sfx: 1 };
    this.voices = 0;
    this.lx = 0;
    this.ly = 0;
    this.lz = 0;
    this.musicMode = 'none';
    this.musicNodes = [];
    this.loops = new Set();
  }

  init() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      this.ctx = new AC();
    } catch (e) {
      return false;
    }
    const ctx = this.ctx;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.knee.value = 10;
    this.comp.ratio.value = 6;
    this.comp.attack.value = 0.003;
    this.comp.release.value = 0.2;
    this.master = ctx.createGain();
    this.master.gain.value = this.vol.master;
    this.master.connect(this.comp);
    this.comp.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = this.vol.sfx;
    this.sfx.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.vol.music;
    this.musicBus.connect(this.master);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(2.2, 2.6);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.35;
    this.reverbSend.connect(this.reverb);
    this.reverb.connect(this.sfx);
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.brownBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const b = this.brownBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      b[i] = last * 3.5;
    }
    this.distCurve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i / 255) * 2 - 1;
      this.distCurve[i] = ((Math.PI + 30) * x) / (Math.PI + 30 * Math.abs(x));
    }
    this._musicTimer = setInterval(() => this._musicTick(), 50);
    return true;
  }

  resume() {
    if (!this.init()) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setVolumes(v) {
    Object.assign(this.vol, v);
    if (!this.ctx) return;
    this.master.gain.value = this.vol.master;
    this.musicBus.gain.value = this.vol.music;
    this.sfx.gain.value = this.vol.sfx;
  }

  _impulse(dur, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  setListener(x, y, z, fx, fy, fz) {
    this.lx = x;
    this.ly = y;
    this.lz = z;
    if (!this.ctx) return;
    const L = this.ctx.listener;
    const t = this.ctx.currentTime;
    if (L.positionX) {
      L.positionX.setValueAtTime(x, t);
      L.positionY.setValueAtTime(y, t);
      L.positionZ.setValueAtTime(z, t);
      L.forwardX.setValueAtTime(fx, t);
      L.forwardY.setValueAtTime(fy, t);
      L.forwardZ.setValueAtTime(fz, t);
      L.upX.setValueAtTime(0, t);
      L.upY.setValueAtTime(1, t);
      L.upZ.setValueAtTime(0, t);
    } else {
      L.setPosition(x, y, z);
      L.setOrientation(fx, fy, fz, 0, 1, 0);
    }
  }

  _ok(pos, maxD = 75) {
    if (!this.ctx || this.ctx.state !== 'running') return false;
    if (this.voices >= MAX_VOICES) return false;
    if (pos) {
      const dx = pos.x - this.lx, dy = pos.y - this.ly, dz = pos.z - this.lz;
      if (dx * dx + dy * dy + dz * dz > maxD * maxD) return false;
    }
    return true;
  }

  _out(pos, vol, dur, wet = 0) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = vol;
    let head = g;
    if (pos) {
      const p = ctx.createPanner();
      p.panningModel = 'equalpower';
      p.distanceModel = 'inverse';
      p.refDistance = 2.5;
      p.maxDistance = 120;
      p.rolloffFactor = 1.15;
      if (p.positionX) {
        p.positionX.value = pos.x;
        p.positionY.value = pos.y;
        p.positionZ.value = pos.z;
      } else p.setPosition(pos.x, pos.y, pos.z);
      g.connect(p);
      p.connect(this.sfx);
      if (wet > 0) {
        const w = ctx.createGain();
        w.gain.value = wet;
        p.connect(w);
        w.connect(this.reverbSend);
      }
    } else {
      g.connect(this.sfx);
      if (wet > 0) {
        const w = ctx.createGain();
        w.gain.value = wet;
        g.connect(w);
        w.connect(this.reverbSend);
      }
    }
    this.voices++;
    setTimeout(() => {
      this.voices--;
      try { g.disconnect(); } catch (e) {}
    }, (dur + 0.3) * 1000);
    return head;
  }

  _noise(t, dur, brown = false) {
    const s = this.ctx.createBufferSource();
    s.buffer = brown ? this.brownBuf : this.noiseBuf;
    s.loop = true;
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
    return s;
  }

  _filter(type, f, q = 1) {
    const fl = this.ctx.createBiquadFilter();
    fl.type = type;
    fl.frequency.value = f;
    fl.Q.value = q;
    return fl;
  }

  _env(param, t, a, peak, d, floor = 0.0001) {
    param.cancelScheduledValues(t);
    param.setValueAtTime(floor, t);
    param.linearRampToValueAtTime(peak, t + a);
    param.exponentialRampToValueAtTime(floor, t + a + d);
  }

  _osc(type, t, dur, f0, f1) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== undefined && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  _nburst(out, t, type, f, q, a, peak, d, fEnd, brown) {
    const n = this._noise(t, a + d, brown);
    const fl = this._filter(type, f, q);
    if (fEnd) fl.frequency.exponentialRampToValueAtTime(fEnd, t + a + d);
    const g = this.ctx.createGain();
    this._env(g.gain, t, a, peak, d);
    n.connect(fl);
    fl.connect(g);
    g.connect(out);
  }

  _tone(out, t, type, f0, f1, a, peak, d) {
    const o = this._osc(type, t, a + d, f0, f1);
    const g = this.ctx.createGain();
    this._env(g.gain, t, a, peak, d);
    o.connect(g);
    g.connect(out);
    return o;
  }

  _voice(out, t, { f0, f1, dur, formant = 800, q = 3, rough = 0.3, vib = 6, vibDepth = 0.05, peak = 0.5, dist = false }) {
    const ctx = this.ctx;
    const o = this._osc('sawtooth', t, dur, f0, f1);
    const lfo = this._osc('sine', t, dur, vib, vib);
    const lg = ctx.createGain();
    lg.gain.value = f0 * vibDepth;
    lfo.connect(lg);
    lg.connect(o.frequency);
    const bp = this._filter('bandpass', formant, q);
    const lp = this._filter('lowpass', formant * 2.5, 0.7);
    const g = ctx.createGain();
    this._env(g.gain, t, Math.min(0.08, dur * 0.2), peak, dur * 0.8);
    let src = o;
    if (dist) {
      const ws = ctx.createWaveShaper();
      ws.curve = this.distCurve;
      o.connect(ws);
      src = ws;
    }
    src.connect(bp);
    bp.connect(lp);
    lp.connect(g);
    g.connect(out);
    if (rough > 0) this._nburst(out, t, 'bandpass', formant * 1.4, 1.2, 0.05, peak * rough, dur * 0.85);
  }

  play(name, pos = null, vol = 1, pitch = 1) {
    if (!this._ok(pos, name === 'explosion' || name === 'brute_roar' || name === 'horde' ? 160 : 75)) return;
    const fn = this.recipes[name];
    if (!fn) return;
    try {
      fn.call(this, pos, vol, pitch, this.ctx.currentTime);
    } catch (e) {}
  }

  get recipes() {
    return RECIPES;
  }

  loop(name, pos, vol = 1) {
    if (!this.ctx) return null;
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = 0;
    let panner = null;
    if (pos) {
      panner = ctx.createPanner();
      panner.panningModel = 'equalpower';
      panner.distanceModel = 'inverse';
      panner.refDistance = 3;
      panner.maxDistance = 120;
      panner.rolloffFactor = 1.2;
      g.connect(panner);
      panner.connect(this.sfx);
    } else g.connect(this.sfx);
    const nodes = [];
    const t = ctx.currentTime;
    const mkOsc = (type, f) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.start(t);
      nodes.push(o);
      return o;
    };
    const mkNoise = (brown) => {
      const s = ctx.createBufferSource();
      s.buffer = brown ? this.brownBuf : this.noiseBuf;
      s.loop = true;
      s.start(t, Math.random());
      nodes.push(s);
      return s;
    };
    if (name === 'cry') {
      const o = mkOsc('triangle', 390);
      const vib = mkOsc('sine', 5.2);
      const vg = ctx.createGain();
      vg.gain.value = 18;
      vib.connect(vg);
      vg.connect(o.frequency);
      const sob = mkOsc('sine', 0.55);
      const sg = ctx.createGain();
      sg.gain.value = 0.5;
      const amp = ctx.createGain();
      amp.gain.value = 0.5;
      sob.connect(sg);
      sg.connect(amp.gain);
      const bp = this._filter('bandpass', 1100, 2);
      o.connect(amp);
      amp.connect(bp);
      bp.connect(g);
      const n = mkNoise(false);
      const nb = this._filter('bandpass', 2400, 2);
      const ng = ctx.createGain();
      ng.gain.value = 0.15;
      n.connect(nb);
      nb.connect(ng);
      ng.connect(amp);
    } else if (name === 'fire') {
      const n = mkNoise(true);
      const lp = this._filter('lowpass', 900, 0.6);
      n.connect(lp);
      lp.connect(g);
      const n2 = mkNoise(false);
      const hp = this._filter('highpass', 3000, 0.5);
      const cg = ctx.createGain();
      cg.gain.value = 0.25;
      const crackle = mkOsc('square', 13);
      const crg = ctx.createGain();
      crg.gain.value = 0.2;
      crackle.connect(crg);
      crg.connect(cg.gain);
      n2.connect(hp);
      hp.connect(cg);
      cg.connect(g);
    } else if (name === 'heli') {
      const n = mkNoise(true);
      const lp = this._filter('lowpass', 500, 0.8);
      const am = ctx.createGain();
      am.gain.value = 0.5;
      const rotor = mkOsc('sine', 11);
      const rg = ctx.createGain();
      rg.gain.value = 0.5;
      rotor.connect(rg);
      rg.connect(am.gain);
      n.connect(lp);
      lp.connect(am);
      am.connect(g);
      const eng = mkOsc('sawtooth', 70);
      const el = this._filter('lowpass', 300, 1);
      const eg = ctx.createGain();
      eg.gain.value = 0.15;
      eng.connect(el);
      el.connect(eg);
      eg.connect(g);
    } else if (name === 'engine') {
      const eng = mkOsc('sawtooth', 48);
      const eng2 = mkOsc('square', 49.5);
      const el = this._filter('lowpass', 380, 2);
      const am = ctx.createGain();
      am.gain.value = 0.6;
      const rum = mkOsc('sine', 7);
      const rg = ctx.createGain();
      rg.gain.value = 0.25;
      rum.connect(rg);
      rg.connect(am.gain);
      eng.connect(el);
      eng2.connect(el);
      el.connect(am);
      am.connect(g);
    } else if (name === 'chainsaw') {
      const eng = mkOsc('sawtooth', 95);
      const eng2 = mkOsc('sawtooth', 190);
      const ws = ctx.createWaveShaper();
      ws.curve = this.distCurve;
      const lp = this._filter('lowpass', 1800, 1);
      eng.connect(ws);
      eng2.connect(ws);
      ws.connect(lp);
      lp.connect(g);
      nodes.engine = [eng, eng2];
    } else if (name === 'acid') {
      const n = mkNoise(false);
      const hp = this._filter('highpass', 2500, 0.8);
      n.connect(hp);
      hp.connect(g);
    } else if (name === 'wind') {
      const n = mkNoise(true);
      const bp = this._filter('bandpass', 400, 0.6);
      const lfo = mkOsc('sine', 0.08);
      const lg = ctx.createGain();
      lg.gain.value = 250;
      lfo.connect(lg);
      lg.connect(bp.frequency);
      n.connect(bp);
      bp.connect(g);
    } else if (name === 'rain') {
      const n = mkNoise(false);
      const hp = this._filter('highpass', 1200, 0.4);
      const lp = this._filter('lowpass', 7000, 0.4);
      n.connect(hp);
      hp.connect(lp);
      lp.connect(g);
    } else if (name === 'heartbeat') {
      const o = mkOsc('sine', 50);
      const am = ctx.createGain();
      am.gain.value = 0;
      const lfo = mkOsc('square', 1.1);
      const lg = ctx.createGain();
      lg.gain.value = 0.5;
      lfo.connect(lg);
      lg.connect(am.gain);
      o.connect(am);
      am.connect(g);
    }
    g.gain.linearRampToValueAtTime(vol, t + 0.4);
    const h = {
      g, panner, nodes, alive: true, vol,
      setPos(p) {
        if (!panner) return;
        if (panner.positionX) {
          panner.positionX.value = p.x;
          panner.positionY.value = p.y;
          panner.positionZ.value = p.z;
        } else panner.setPosition(p.x, p.y, p.z);
      },
      setVol: (v) => {
        if (!h.alive) return;
        h.vol = v;
        g.gain.setTargetAtTime(v, ctx.currentTime, 0.1);
      },
      setPitch: (m) => {
        if (nodes.engine) for (const o of nodes.engine) o.frequency.setTargetAtTime(95 * m * (o === nodes.engine[1] ? 2 : 1), ctx.currentTime, 0.05);
      },
      stop: (fade = 0.4) => {
        if (!h.alive) return;
        h.alive = false;
        this.loops.delete(h);
        const tt = ctx.currentTime;
        g.gain.cancelScheduledValues(tt);
        g.gain.setValueAtTime(g.gain.value, tt);
        g.gain.linearRampToValueAtTime(0, tt + fade);
        setTimeout(() => {
          for (const n of nodes) {
            try { n.stop(); } catch (e) {}
          }
          try { g.disconnect(); } catch (e) {}
        }, fade * 1000 + 100);
      },
    };
    if (pos) h.setPos(pos);
    this.loops.add(h);
    return h;
  }

  stopAllLoops() {
    for (const h of [...this.loops]) h.stop(0.2);
  }

  setMusic(mode) {
    if (!this.ctx || mode === this.musicMode) return;
    this.musicMode = mode;
    const t = this.ctx.currentTime;
    for (const n of this.musicNodes) {
      try {
        n.g.gain.cancelScheduledValues(t);
        n.g.gain.setValueAtTime(n.g.gain.value, t);
        n.g.gain.linearRampToValueAtTime(0, t + 2);
        for (const o of n.oscs) o.stop(t + 2.1);
      } catch (e) {}
    }
    this.musicNodes = [];
    this.step = 0;
    this.nextBeat = t + 0.1;
    const pads = {
      calm: [[55, 0.05], [82.4, 0.03], [110.5, 0.015]],
      horde: [[55, 0.06], [58.3, 0.05], [110, 0.03]],
      brute: [[41.2, 0.09], [43.6, 0.06], [82.4, 0.04]],
      finale: [[55, 0.06], [65.4, 0.04], [82.4, 0.04]],
      victory: [[130.8, 0.05], [164.8, 0.05], [196, 0.05], [261.6, 0.03]],
      defeat: [[55, 0.07], [65.4, 0.05], [77.8, 0.05]],
    }[mode];
    if (pads) {
      const g = this.ctx.createGain();
      g.gain.value = 0;
      const lp = this._filter('lowpass', mode === 'victory' ? 2400 : 700, 0.7);
      g.connect(lp);
      lp.connect(this.musicBus);
      const oscs = [];
      for (const [f, v] of pads) {
        for (const det of [-6, 6]) {
          const o = this.ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = f;
          o.detune.value = det;
          const og = this.ctx.createGain();
          og.gain.value = v;
          o.connect(og);
          og.connect(g);
          o.start(t);
          oscs.push(o);
        }
      }
      g.gain.linearRampToValueAtTime(1, t + (mode === 'calm' ? 6 : 1.5));
      if (mode === 'victory' || mode === 'defeat') {
        g.gain.setValueAtTime(1, t + 5);
        g.gain.linearRampToValueAtTime(0, t + 9);
        for (const o of oscs) o.stop(t + 9.2);
      }
      this.musicNodes.push({ g, oscs });
    }
  }

  _musicTick() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const mode = this.musicMode;
    const patterns = {
      horde: { bpm: 168, kick: 'x...x...x.x.x...', snare: '....x.......x..x', tom: '..x....x..x....x', bass: [55, 0, 0, 55, 0, 0, 58, 0, 55, 0, 0, 55, 0, 52, 0, 0] },
      brute: { bpm: 96, kick: 'x..x..x.x..x..x.', snare: '....x.......x...', tom: 'x.....x.....x.x.', bass: [41, 0, 0, 41, 0, 0, 44, 0, 41, 0, 0, 41, 0, 0, 39, 0] },
      finale: { bpm: 140, kick: 'x...x...x...x...', snare: '....x.......x...', tom: '......x.......xx', bass: [55, 0, 55, 0, 65, 0, 55, 0, 49, 0, 49, 0, 58, 0, 52, 0] },
    };
    const p = patterns[mode];
    if (!p) return;
    const ctx = this.ctx;
    const stepDur = 60 / p.bpm / 4;
    while (this.nextBeat < ctx.currentTime + 0.2) {
      const t = this.nextBeat;
      const s = this.step % 16;
      const out = this.musicBus;
      if (p.kick[s] === 'x') this._tone(out, t, 'sine', 120, 40, 0.005, 0.7, 0.25);
      if (p.snare[s] === 'x') {
        this._nburst(out, t, 'bandpass', 1800, 0.8, 0.002, 0.35, 0.16);
        this._tone(out, t, 'triangle', 220, 160, 0.002, 0.2, 0.08);
      }
      if (p.tom[s] === 'x') this._tone(out, t, 'sine', 160, 90, 0.004, 0.4, 0.22);
      const bn = p.bass[s];
      if (bn) {
        const o = this._osc('sawtooth', t, stepDur * 1.8, bn, bn);
        const lp = this._filter('lowpass', 420, 4);
        lp.frequency.setValueAtTime(900, t);
        lp.frequency.exponentialRampToValueAtTime(200, t + stepDur * 1.8);
        const g = ctx.createGain();
        this._env(g.gain, t, 0.01, 0.22, stepDur * 1.7);
        o.connect(lp);
        lp.connect(g);
        g.connect(out);
      }
      this.nextBeat += stepDur;
      this.step++;
    }
  }
}

const GUNS = {
  pistol: { crack: 2600, body: 900, thump: 140, cd: 0.09, bd: 0.18, v: 0.55, wet: 0.25 },
  magnum: { crack: 1900, body: 700, thump: 100, cd: 0.14, bd: 0.32, v: 0.85, wet: 0.45 },
  smg: { crack: 3000, body: 1100, thump: 160, cd: 0.06, bd: 0.12, v: 0.42, wet: 0.15 },
  smg_silenced: { crack: 4200, body: 1500, thump: 220, cd: 0.04, bd: 0.07, v: 0.18, wet: 0.03 },
  rifle: { crack: 2200, body: 800, thump: 110, cd: 0.08, bd: 0.2, v: 0.6, wet: 0.3 },
  ak: { crack: 1800, body: 650, thump: 95, cd: 0.1, bd: 0.24, v: 0.68, wet: 0.35 },
  shotgun: { crack: 1400, body: 500, thump: 70, cd: 0.12, bd: 0.4, v: 0.9, wet: 0.45 },
  sniper: { crack: 1500, body: 600, thump: 80, cd: 0.16, bd: 0.5, v: 0.95, wet: 0.6 },
  lmg: { crack: 1900, body: 700, thump: 90, cd: 0.1, bd: 0.24, v: 0.7, wet: 0.35 },
  glauncher: { crack: 900, body: 400, thump: 60, cd: 0.05, bd: 0.2, v: 0.6, wet: 0.2 },
};

function gun(p) {
  return function (pos, vol, pitch, t) {
    const out = this._out(pos, p.v * vol, p.bd + 0.6, p.wet);
    this._nburst(out, t, 'bandpass', p.crack * pitch, 0.9, 0.001, 1.0, p.cd);
    this._nburst(out, t, 'lowpass', p.body * pitch, 0.7, 0.002, 0.9, p.bd, p.body * 0.4);
    this._tone(out, t, 'sine', p.thump * pitch, p.thump * 0.35, 0.002, 0.9, p.bd * 0.9);
  };
}

const RECIPES = {
  ...Object.fromEntries(Object.entries(GUNS).map(([k, v]) => [k, gun(v)])),
  explosion(pos, vol, pitch, t) {
    const out = this._out(pos, 1.2 * vol, 2.2, 0.8);
    this._nburst(out, t, 'lowpass', 3500, 0.7, 0.005, 1.2, 1.6, 120, true);
    this._nburst(out, t, 'lowpass', 2000, 0.5, 0.002, 0.8, 0.5, 200);
    this._tone(out, t, 'sine', 90, 25, 0.005, 1.2, 1.2);
    this._nburst(out, t + 0.05, 'highpass', 3000, 0.5, 0.01, 0.15, 0.9);
  },
  reload(pos, vol, pitch, t) {
    const out = this._out(pos, 0.35 * vol, 1.6);
    this._nburst(out, t + 0.05, 'highpass', 2500, 1, 0.001, 0.6, 0.04);
    this._nburst(out, t + 0.5 * pitch, 'bandpass', 1400, 2, 0.002, 0.5, 0.08);
    this._nburst(out, t + 1.0 * pitch, 'highpass', 3000, 1, 0.001, 0.7, 0.05);
  },
  shell(pos, vol, pitch, t) {
    const out = this._out(pos, 0.3 * vol, 0.3);
    this._nburst(out, t, 'bandpass', 1700, 2, 0.002, 0.6, 0.06);
    this._tone(out, t, 'triangle', 900, 700, 0.001, 0.15, 0.04);
  },
  pump(pos, vol, pitch, t) {
    const out = this._out(pos, 0.45 * vol, 0.6);
    this._nburst(out, t, 'bandpass', 900, 1.5, 0.01, 0.6, 0.1, 1500);
    this._nburst(out, t + 0.18, 'bandpass', 1400, 1.5, 0.01, 0.7, 0.08, 800);
  },
  empty(pos, vol, pitch, t) {
    const out = this._out(pos, 0.3 * vol, 0.2);
    this._nburst(out, t, 'highpass', 4000, 1, 0.001, 0.6, 0.03);
  },
  swing(pos, vol, pitch, t) {
    const out = this._out(pos, 0.35 * vol, 0.4);
    this._nburst(out, t, 'bandpass', 500 * pitch, 1.5, 0.05, 0.7, 0.18, 2200 * pitch);
  },
  hit(pos, vol, pitch, t) {
    const out = this._out(pos, 0.45 * vol, 0.3);
    this._nburst(out, t, 'lowpass', 900 * pitch, 1, 0.002, 0.9, 0.1);
    this._tone(out, t, 'sine', 140 * pitch, 60, 0.002, 0.6, 0.1);
  },
  headshot(pos, vol, pitch, t) {
    const out = this._out(pos, 0.55 * vol, 0.4);
    this._nburst(out, t, 'bandpass', 2600, 1.2, 0.001, 0.9, 0.08);
    this._nburst(out, t + 0.01, 'lowpass', 700, 1, 0.002, 0.8, 0.15);
  },
  clang(pos, vol, pitch, t) {
    const out = this._out(pos, 0.5 * vol, 0.9);
    for (const f of [820, 1240, 1960]) this._tone(out, t, 'triangle', f * pitch, f * pitch * 0.98, 0.001, 0.3, 0.7);
  },
  shove(pos, vol, pitch, t) {
    const out = this._out(pos, 0.4 * vol, 0.4);
    this._nburst(out, t, 'bandpass', 400, 1.2, 0.02, 0.6, 0.15, 1400);
    this._tone(out, t + 0.08, 'sine', 110, 60, 0.002, 0.5, 0.1);
  },
  impact(pos, vol, pitch, t) {
    const out = this._out(pos, 0.25 * vol, 0.2);
    this._nburst(out, t, 'bandpass', 2200 * pitch, 1.5, 0.001, 0.5, 0.05);
  },
  ricochet(pos, vol, pitch, t) {
    const out = this._out(pos, 0.2 * vol, 0.4);
    this._tone(out, t, 'sine', 3200 * pitch, 1400, 0.002, 0.25, 0.25);
  },
  pickup(pos, vol, pitch, t) {
    const out = this._out(null, 0.25 * vol, 0.4);
    this._tone(out, t, 'triangle', 620, 620, 0.005, 0.5, 0.08);
    this._tone(out, t + 0.07, 'triangle', 930, 930, 0.005, 0.5, 0.12);
  },
  ammo(pos, vol, pitch, t) {
    const out = this._out(null, 0.35 * vol, 0.6);
    for (let i = 0; i < 4; i++) this._nburst(out, t + i * 0.07, 'bandpass', 2000 + i * 300, 2, 0.001, 0.5, 0.05);
  },
  heal(pos, vol, pitch, t) {
    const out = this._out(pos, 0.3 * vol, 1);
    [523, 659, 784].forEach((f, i) => this._tone(out, t + i * 0.1, 'sine', f, f, 0.01, 0.35, 0.4));
  },
  bandage(pos, vol, pitch, t) {
    const out = this._out(pos, 0.25 * vol, 0.5);
    this._nburst(out, t, 'bandpass', 3000, 1, 0.05, 0.5, 0.3);
  },
  pills(pos, vol, pitch, t) {
    const out = this._out(pos, 0.3 * vol, 0.5);
    for (let i = 0; i < 5; i++) this._nburst(out, t + i * 0.04, 'highpass', 3500, 1, 0.001, 0.4, 0.03);
  },
  footstep(pos, vol, pitch, t) {
    const out = this._out(pos, 0.12 * vol, 0.15);
    this._nburst(out, t, 'lowpass', 600 * pitch, 1, 0.002, 0.8, 0.07);
  },
  land(pos, vol, pitch, t) {
    const out = this._out(pos, 0.3 * vol, 0.3);
    this._nburst(out, t, 'lowpass', 400, 1, 0.002, 0.9, 0.12);
    this._tone(out, t, 'sine', 90, 50, 0.002, 0.5, 0.1);
  },
  hurt(pos, vol, pitch, t) {
    const out = this._out(pos, 0.35 * vol, 0.4);
    this._voice(out, t, { f0: 190 * pitch, f1: 120 * pitch, dur: 0.25, formant: 700, q: 2, rough: 0.4, peak: 0.6 });
  },
  hurt_f(pos, vol, pitch, t) {
    const out = this._out(pos, 0.35 * vol, 0.4);
    this._voice(out, t, { f0: 330 * pitch, f1: 230 * pitch, dur: 0.25, formant: 1000, q: 2, rough: 0.35, peak: 0.6 });
  },
  downed(pos, vol, pitch, t) {
    const out = this._out(null, 0.4 * vol, 2.5);
    this._tone(out, t, 'sine', 220, 110, 0.05, 0.5, 2);
    this._tone(out, t, 'sine', 233, 116, 0.05, 0.4, 2);
  },
  revived(pos, vol, pitch, t) {
    const out = this._out(null, 0.3 * vol, 1.2);
    [392, 523, 659].forEach((f, i) => this._tone(out, t + i * 0.12, 'triangle', f, f, 0.01, 0.4, 0.5));
  },
  ui(pos, vol, pitch, t) {
    const out = this._out(null, 0.2 * vol, 0.1);
    this._tone(out, t, 'square', 900 * pitch, 900 * pitch, 0.001, 0.15, 0.04);
  },
  chat(pos, vol, pitch, t) {
    const out = this._out(null, 0.2 * vol, 0.3);
    this._tone(out, t, 'sine', 880, 880, 0.005, 0.4, 0.1);
    this._tone(out, t + 0.08, 'sine', 1320, 1320, 0.005, 0.3, 0.12);
  },
  beep(pos, vol, pitch, t) {
    const out = this._out(pos, 0.35 * vol, 0.15);
    this._tone(out, t, 'square', 1800, 1800, 0.002, 0.4, 0.05);
  },
  throw(pos, vol, pitch, t) {
    const out = this._out(pos, 0.3 * vol, 0.4);
    this._nburst(out, t, 'bandpass', 700, 1, 0.04, 0.6, 0.2, 1800);
  },
  glass(pos, vol, pitch, t) {
    const out = this._out(pos, 0.5 * vol, 0.9, 0.2);
    this._nburst(out, t, 'highpass', 4000, 0.8, 0.001, 0.8, 0.25);
    for (let i = 0; i < 6; i++) this._tone(out, t + Math.random() * 0.3, 'sine', 3000 + Math.random() * 3000, 2800, 0.001, 0.15, 0.1);
  },
  ignite(pos, vol, pitch, t) {
    const out = this._out(pos, 0.6 * vol, 1.2, 0.3);
    this._nburst(out, t, 'lowpass', 2500, 0.6, 0.02, 0.9, 0.9, 300, true);
  },
  splat(pos, vol, pitch, t) {
    const out = this._out(pos, 0.5 * vol, 0.8);
    this._nburst(out, t, 'lowpass', 700, 1, 0.005, 0.9, 0.5, 200, true);
    this._tone(out, t, 'sine', 70, 40, 0.005, 0.6, 0.4);
  },
  groan(pos, vol, pitch, t) {
    const out = this._out(pos, 0.3 * vol, 1.5);
    const f = (80 + Math.random() * 50) * pitch;
    this._voice(out, t, { f0: f, f1: f * 0.8, dur: 0.8 + Math.random() * 0.6, formant: 550 + Math.random() * 300, q: 4, rough: 0.3, vib: 5, vibDepth: 0.06, peak: 0.5 });
  },
  alert(pos, vol, pitch, t) {
    const out = this._out(pos, 0.4 * vol, 1);
    const f = (220 + Math.random() * 80) * pitch;
    this._voice(out, t, { f0: f, f1: f * 1.4, dur: 0.55, formant: 1200, q: 3, rough: 0.5, vib: 9, vibDepth: 0.08, peak: 0.6 });
  },
  attack(pos, vol, pitch, t) {
    const out = this._out(pos, 0.38 * vol, 0.6);
    const f = (150 + Math.random() * 50) * pitch;
    this._voice(out, t, { f0: f, f1: f * 0.6, dur: 0.35, formant: 900, q: 2, rough: 0.7, peak: 0.55, dist: true });
  },
  zdie(pos, vol, pitch, t) {
    const out = this._out(pos, 0.35 * vol, 0.8);
    const f = (140 + Math.random() * 40) * pitch;
    this._voice(out, t, { f0: f, f1: f * 0.45, dur: 0.5, formant: 600, q: 3, rough: 0.5, peak: 0.5 });
  },
  horde(pos, vol, pitch, t) {
    const out = this._out(null, 0.5 * vol, 3.5, 0.6);
    for (let i = 0; i < 7; i++) {
      const f = 250 + Math.random() * 180;
      this._voice(out, t + Math.random() * 0.6, { f0: f, f1: f * (1.2 + Math.random() * 0.4), dur: 1.6 + Math.random(), formant: 1100 + Math.random() * 500, q: 3, rough: 0.6, vib: 8, vibDepth: 0.1, peak: 0.28 });
    }
    this._nburst(out, t, 'bandpass', 1200, 0.6, 0.6, 0.4, 2.2);
  },
  leaper_scream(pos, vol, pitch, t) {
    const out = this._out(pos, 0.6 * vol, 1);
    this._voice(out, t, { f0: 600, f1: 950, dur: 0.6, formant: 2000, q: 3, rough: 0.6, vib: 14, vibDepth: 0.06, peak: 0.6, dist: true });
  },
  leaper_growl(pos, vol, pitch, t) {
    const out = this._out(pos, 0.45 * vol, 1.2);
    this._voice(out, t, { f0: 75, f1: 65, dur: 0.9, formant: 450, q: 2, rough: 0.8, vib: 18, vibDepth: 0.1, peak: 0.6 });
  },
  spewer(pos, vol, pitch, t) {
    const out = this._out(pos, 0.5 * vol, 1.4);
    this._voice(out, t, { f0: 60, f1: 50, dur: 1.1, formant: 300, q: 2, rough: 1.2, vib: 12, vibDepth: 0.2, peak: 0.6 });
  },
  vomit(pos, vol, pitch, t) {
    const out = this._out(pos, 0.7 * vol, 1.6);
    this._nburst(out, t, 'lowpass', 1200, 1, 0.05, 1, 1.3, 250, true);
    this._voice(out, t, { f0: 90, f1: 60, dur: 1.2, formant: 400, q: 2, rough: 1, vib: 16, vibDepth: 0.25, peak: 0.5 });
  },
  strangler(pos, vol, pitch, t) {
    const out = this._out(pos, 0.4 * vol, 1);
    for (let i = 0; i < 3; i++) this._nburst(out, t + i * 0.22, 'bandpass', 1100, 1.5, 0.01, 0.7, 0.12);
  },
  tongue(pos, vol, pitch, t) {
    const out = this._out(pos, 0.55 * vol, 0.6);
    this._nburst(out, t, 'highpass', 3000, 1, 0.005, 0.7, 0.3, 700);
    this._tone(out, t, 'sine', 900, 180, 0.002, 0.5, 0.25);
  },
  rammer(pos, vol, pitch, t) {
    const out = this._out(pos, 0.7 * vol, 1.5, 0.3);
    this._voice(out, t, { f0: 95, f1: 62, dur: 1.2, formant: 420, q: 2, rough: 0.9, vib: 7, vibDepth: 0.06, peak: 0.7, dist: true });
  },
  slam(pos, vol, pitch, t) {
    const out = this._out(pos, 0.7 * vol, 0.6, 0.2);
    this._tone(out, t, 'sine', 80, 30, 0.002, 1, 0.35);
    this._nburst(out, t, 'lowpass', 500, 1, 0.002, 0.9, 0.25);
  },
  spit(pos, vol, pitch, t) {
    const out = this._out(pos, 0.5 * vol, 0.5);
    this._nburst(out, t, 'bandpass', 1800, 2, 0.005, 0.8, 0.12);
    this._tone(out, t, 'sine', 320, 140, 0.005, 0.5, 0.2);
  },
  corroder(pos, vol, pitch, t) {
    const out = this._out(pos, 0.45 * vol, 1);
    this._voice(out, t, { f0: 380, f1: 300, dur: 0.7, formant: 1500, q: 4, rough: 0.6, vib: 10, vibDepth: 0.12, peak: 0.45 });
  },
  sizzle(pos, vol, pitch, t) {
    const out = this._out(pos, 0.35 * vol, 0.8);
    this._nburst(out, t, 'highpass', 3500, 0.7, 0.05, 0.6, 0.6);
  },
  brute_roar(pos, vol, pitch, t) {
    const out = this._out(pos, 1.0 * vol, 2.5, 0.6);
    this._voice(out, t, { f0: 62, f1: 42, dur: 2, formant: 300, q: 1.5, rough: 1, vib: 5, vibDepth: 0.08, peak: 0.9, dist: true });
    this._tone(out, t, 'sine', 45, 30, 0.1, 0.6, 1.8);
  },
  brute_step(pos, vol, pitch, t) {
    const out = this._out(pos, 0.55 * vol, 0.5);
    this._tone(out, t, 'sine', 55, 28, 0.002, 1, 0.3);
    this._nburst(out, t, 'lowpass', 250, 1, 0.002, 0.6, 0.2);
  },
  punch(pos, vol, pitch, t) {
    const out = this._out(pos, 0.8 * vol, 0.6, 0.2);
    this._tone(out, t, 'sine', 120, 40, 0.002, 1, 0.3);
    this._nburst(out, t, 'lowpass', 900, 1, 0.002, 1, 0.2);
  },
  rock(pos, vol, pitch, t) {
    const out = this._out(pos, 0.6 * vol, 1.2);
    this._nburst(out, t, 'bandpass', 300, 1, 0.3, 0.7, 0.8, 900);
  },
  crumble(pos, vol, pitch, t) {
    const out = this._out(pos, 0.7 * vol, 1, 0.3);
    this._nburst(out, t, 'lowpass', 1200, 0.8, 0.005, 1, 0.7, 150, true);
    this._tone(out, t, 'sine', 70, 30, 0.002, 0.8, 0.4);
  },
  weeper_scream(pos, vol, pitch, t) {
    const out = this._out(pos, 1.0 * vol, 2, 0.5);
    this._voice(out, t, { f0: 700, f1: 1150, dur: 1.5, formant: 2200, q: 2, rough: 0.7, vib: 11, vibDepth: 0.05, peak: 0.8, dist: true });
  },
  rescue_radio(pos, vol, pitch, t) {
    const out = this._out(pos, 0.5 * vol, 2);
    this._nburst(out, t, 'bandpass', 2000, 2, 0.05, 0.4, 1.4);
    [440, 554, 659].forEach((f, i) => this._tone(out, t + 0.3 + i * 0.2, 'square', f, f, 0.01, 0.12, 0.15));
  },
  alarm(pos, vol, pitch, t) {
    const out = this._out(pos, 0.5 * vol, 2.2);
    for (let i = 0; i < 4; i++) this._tone(out, t + i * 0.5, 'square', 700, 900, 0.02, 0.35, 0.4);
  },
};
