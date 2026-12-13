// Original score and Foley. Everything is made locally after the first gesture.
(() => {
  'use strict';
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, Number(v) || 0));
  const hz = n => 73.41619 * 2 ** (n / 12); // semitones above D2
  const phrases = [
    [24, 31, 26, 27, 26, 19, 22, 14],
    [15, 22, 26, 24, 19, 15, 12, 14],
    [10, 17, 24, 26, 22, 19, 14, 17],
    [19, 26, 31, 34, 27, 26, 19, 24]
  ];
  const rests = [1.6, 2.8, .95, 3.2, 1.4, 2.6, 3.4, 9];
  const cooldown = { step:.11, move:.075, rumble:.65, scrape:.095, flap:.24, click:.06, pulse:.25 };

  class TideAudio {
    constructor() {
      this.volume = .8;
      this.muted = false;
      this.mode = 'title';
      this.chapter = 0;
      this.last = Object.create(null);
      this.active = 0;
      this.foot = -1;
      this.surface = 'rock';
      this.visibility = () => this._output();
    }

    unlock() {
      if (this.failed) return;
      try {
        if (!this.ctx) {
          const Context = window.AudioContext || window.webkitAudioContext;
          if (!Context) return;
          this.ctx = new Context({latencyHint:'interactive'});
          this._build();
          document.addEventListener('visibilitychange', this.visibility);
        }
        if (['interrupted', 'suspended'].includes(this.ctx.state)) {
          this.ctx.resume().catch(() => {}); // another gesture can retry
        }
      } catch (_) {
        this.failed = true;
        this.dispose();
      }
    }

    dispose() {
      document.removeEventListener('visibilitychange', this.visibility);
      this.ctx?.close?.().catch(() => {});
      this.ctx = null;
    }

    setVolume(v) { this.volume = clamp(v); this._output(); }
    setMuted(v) { this.muted = !!v; this._output(); }
    _output() {
      if (!this.ctx) return;
      const v = (this.muted || document.hidden) ? 0 : this.volume;
      this.master.gain.setTargetAtTime(v, this.ctx.currentTime, .018);
    }

    _gain(level, destination) {
      const node = this.ctx.createGain();
      node.gain.value = level;
      if (destination) node.connect(destination);
      return node;
    }

    _pan(dest, pan) {
      if (!pan || !this.ctx.createStereoPanner) return dest;
      const node = this.ctx.createStereoPanner();
      node.pan.value = clamp(pan, -1, 1);
      node.connect(dest);
      return node;
    }

    _filter(freq, q) {
      const node = this.ctx.createBiquadFilter();
      node.type = 'bandpass';
      node.frequency.value = freq;
      node.Q.value = q;
      return node;
    }

    _osc(freq, wave) {
      const osc = this.ctx.createOscillator();
      osc.frequency.value = freq;
      if (typeof wave === 'string') osc.type = wave;
      else osc.setPeriodicWave(wave);
      return osc;
    }

    _lfo(param, freq, amount) {
      const osc = this._osc(freq, 'sine');
      osc.connect(this._gain(amount, param));
      osc.start();
    }

    _build() {
      const c = this.ctx, sr = c.sampleRate;
      this.master = this._gain(0, c.destination);
      const limiter = c.createDynamicsCompressor();
      limiter.threshold.value = -12;
      limiter.knee.value = 10;
      limiter.ratio.value = 6;
      limiter.attack.value = .004;
      limiter.release.value = .25;
      limiter.connect(this.master);
      this.dry = limiter;
      this.bed = this._gain(0, limiter);

      // A diffuse stone cistern, with a short delay before the first reflections.
      const impulse = c.createBuffer(2, Math.floor(2.55 * sr), sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = impulse.getChannelData(ch);
        let smooth = 0;
        for (let i = Math.floor(.032 * sr); i < d.length; i++) {
          smooth = .72 * smooth + .28 * rand(-1, 1);
          d[i] = smooth * (1 - i / d.length) ** 3.6;
        }
      }
      const convolver = c.createConvolver();
      convolver.buffer = impulse;
      convolver.connect(this._gain(.55, limiter));
      this.room = convolver;
      this.music = this._gain(1, this.bed);
      this.music.connect(this._gain(1.1, this.room));
      this.bow = c.createPeriodicWave(new Float32Array(7), new Float32Array([0,1,.38,.22,.06,.045,.02]));
      this.felt = c.createPeriodicWave(new Float32Array(6), new Float32Array([0,1,.23,.13,.045,.01]));

      // Sum noise at several time scales; avoid a discontinuity at the loop seam.
      this.noise = c.createBuffer(1, Math.floor(sr * 4.7), sr);
      const n = this.noise.getChannelData(0);
      let a = 0, b = 0, d = 0;
      for (let i = 0; i < n.length; i++) {
        const r = rand(-1,1);
        a = a * .997 + .062*r;
        b = b * .97 + .205*r;
        d = d * .75 + .5*r;
        n[i] = (a + b + d + r) * .12 * Math.min(1, i/512, (n.length-i)/512);
      }
      this.wind = this._gain(.28, this.bed);
      this.sea = this._gain(.25, this.bed);
      this.motor = this._gain(0, this.bed);
      const air = this._layer(this.wind, 340, .72, .75, -.4, .043, .35);
      this._lfo(air.frequency, .061, 136);
      this._layer(this.wind, 1280, .61, .30, .47, .079, .1);
      this._layer(this.wind, 5300, .8, .19, -.17, .02, .04);
      this._layer(this.sea, 190, .65, .94, .26, .096, .56);
      this._layer(this.sea, 1150, .51, .37, -.32, .101, .28);
      this._layer(this.motor, 90, 1.6, .56, 0, 3.1, .26);
      const engine = this._osc(hz(-12), this.bow);
      engine.connect(this._gain(.09, this.motor));
      this._lfo(engine.frequency, 1.56, .58);
      engine.start();
      this.nextMix = 0;
      this.nextHorn = c.currentTime + rand(6, 11);
      this.nextDrop = c.currentTime + rand(1, 3);
      this.nextDetail = c.currentTime + rand(4, 8);
      this._mixScene();
      this._output();
    }

    _layer(dest, freq, q, volume, pan, swell, depth) {
      const source = this.ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      source.playbackRate.value = rand(.8, 1.12);
      const filter = this._filter(freq, q);
      const level = this._gain(volume, this._pan(dest, pan));
      this._lfo(level.gain, swell, depth);
      source.connect(filter).connect(level);
      source.start(0, rand(0,4));
      return filter;
    }

    scene(mode, chapter = this.chapter) {
      chapter = clamp(Math.floor(chapter), 0, 3);
      if (mode === this.mode && this.chapter === chapter) return;
      this.chapter = chapter;
      this.mode = mode;
      if (this.ctx) this._mixScene();
    }

    _mixScene() {
      const now = this.ctx.currentTime;
      const level = {title:.97, play:1, pause:.32, dead:.22, end:.84}[this.mode] ?? 1;
      this.bed.gain.setTargetAtTime(level, now, .44);
      this.nextNote = now + ({title:.25, end:5.7}[this.mode] ?? 2.2);
      this.note = 0;
      this.nextMix = 0;
    }

    update(dt, {x = 0, speed = 0, water = .42, machine = 0, wind = .45, surface} = {}) {
      if (surface) this.surface = surface;
      if (!this.ctx || this.muted || document.hidden) return;
      const t = this.ctx.currentTime;
      if (t < this.nextMix) return;
      this.nextMix = t + .055;
      const menu = this.mode === 'title' || this.mode === 'end';
      if (this.mode === 'pause' || this.mode === 'dead') return;
      this.wind.gain.setTargetAtTime(.12 + .19*clamp(wind) + .03*clamp(Math.abs(speed)/240), t, .45);
      this.sea.gain.setTargetAtTime(.06 + .27*clamp(water), t, .62);
      this.motor.gain.setTargetAtTime(menu ? 0 : .61*clamp(machine), t, .24);

      if (t >= this.nextNote) {
        const i = this.note, n = phrases[this.chapter][i];
        const pan = .31*Math.sin(i*1.7 + x/600);
        const note = hz(n + (this.mode === 'end' && n < 20 ? 12 : 0));
        this._key(note, menu ? .058 : .037, pan, 0, 4.8, this.music);
        if (i === 0 || i === 4) {
          const drone = hz([0,3,-2,-5][this.chapter]);
          this._tone(drone, drone*.998, .028, -pan, 0, 1.8, 8.6, this.bow, this.music);
          this._tone(drone*1.503, drone*1.496, .017, pan, 0, 2, 9, 'sine', this.music);
        }
        this.nextNote = t + rests[i] * (menu ? 1 : 1.65);
        this.note = (i+1) % 8;
      }
      if (t >= this.nextHorn) {
        const side = Math.random() < .5 ? -.57 : .57;
        this._tone(108, 110, .034, side, 0, 1.05, 5.7, this.bow, this.music);
        this._tone(73.9, 73.2, .032, side, .21, .85, 6.1, this.bow, this.music);
        this.nextHorn = t + rand(29,52);
      }
      if (t >= this.nextDrop) {
        this._noise(3100, 1.25, .064, rand(-.85,.85), 0, .005, .105, this.bed);
        this.nextDrop = t + rand(.6,3.9);
      }
      if (t >= this.nextDetail) {
        const side = rand(-.85,.85);
        if (this.chapter === 0) {
          // Leaves stirring in a gust; irregular flutter across the sound field.
          for (let i=0;i<4;i++) this._noise(rand(1200,2600),1.1,.14,side-i*.06,i*.18,.12,.69,this.bed);
        } else if (this.chapter === 1) {
          // A mooring rope creaks under tension.
          this._noise(640, 5, .29, side, 0, .16, 1.5, this.music);
          this._tone(175,132,.017,side,.1,.24,1.45,this.bow,this.music);
        } else if (this.chapter === 2) {
          // Water hitting a hollow pipe.
          for (const lag of [0,.32]) {
            const pitch = rand(422,525);
            this._tone(pitch,pitch*1.24,.024,side,lag,.003,.19,'sine',this.music);
            this._tone(293,293,.013,side,lag,.009,1.16,this.felt,this.music);
          }
        } else {
          this._key(hz(19), .024, side, 0, 5, this.music);
        }
        this.nextDetail = t + rand(8,17);
      }
    }

    // Material resonances sit underneath the shared heel and scuff transients.
    _contact(power, pan, pitch) {
      const f = pitch * (1 + this.foot * .035);
      switch (this.surface) {
        case 'pier': case 'bridge': case 'crate':
          this._tone(175*f,147*f,.052*power,pan,.012,.004,.23,this.bow);
          this._noise(312*f,2.1,.37*power,pan,.047,.008,.16);
          break;
        case 'deck': case 'ferry': case 'metal':
          this._tone(355*f,352*f,.038*power,pan,.006,.003,.39);
          this._tone(822*f,820*f,.018*power,pan,.012,.004,.25);
          break;
        case 'echo':
          this._key(hz(this.foot < 0 ? 24 : 31), .023*power, pan, .025, 1.2);
          break;
        default:
          this._noise(2170*f,.82,.21*power,pan,rand(.042,.087),.008,.12);
      }
    }

    // Short voices own their envelopes and stop themselves on the audio clock.
    _voice(source, out, gain, pan, delay, attack, length, dest, wet = .3) {
      if (this.active >= 80 || gain <= 0) return;
      const t = this.ctx.currentTime + delay;
      const level = this._gain(0, this._pan(dest, pan));
      if (dest === this.dry && wet) level.connect(this._gain(wet, this.room));
      out.connect(level);
      const env = level.gain;
      env.setValueAtTime(0, t);
      env.linearRampToValueAtTime(gain, t + attack);
      env.exponentialRampToValueAtTime(Math.max(.000001, gain*.002), t + length);
      env.linearRampToValueAtTime(0, t + length + .008);
      this.active++;
      source.onended = () => { source.disconnect(); this.active--; };
      source.start(t, source.buffer ? rand(0, 2.4) : 0);
      source.stop(t + length + .012);
    }

    _tone(f, end, gain, pan, delay, attack, length, wave = 'sine', dest = this.dry) {
      const osc = this._osc(f, wave);
      const start = this.ctx.currentTime + delay;
      osc.frequency.setValueAtTime(f, start);
      osc.frequency.exponentialRampToValueAtTime(end, start + length*.7);
      this._voice(osc, osc, gain, pan, delay, attack, length, dest, .61);
    }

    _noise(freq, q, gain, pan, delay, attack, length, dest = this.dry) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      const filter = this._filter(freq, q);
      src.connect(filter);
      this._voice(src, filter, gain, pan, delay, attack, length, dest);
    }

    _key(f, gain, pan, delay, length, dest = this.dry) {
      this._tone(f, f*.999, gain, pan, delay, .013, length, this.felt, dest);
      this._tone(f*2.008, f*2.002, gain*.31, pan, delay, .009, length*.58, 'sine', dest);
      this._tone(f*4.08, f*4.07, gain*.11, pan, delay, .004, length*.22, 'sine', dest);
    }

    play(name, power = 1, pan = 0) {
      if (!this.ctx || this.muted || document.hidden || this.volume === 0) return;
      const t = this.ctx.currentTime, p = clamp(power, 0, 1.45);
      if (!p || t - (this.last[name] ?? -1) < (cooldown[name] || .035)) return;
      this.last[name] = t;
      const tone = (from, to, v, dur, a=.005, delay=0, wave='sine') =>
        this._tone(from, to, v*p, pan, delay, a, dur, wave);
      const air = (f, v, dur, a=.003, delay=0, q=.78) =>
        this._noise(f, q, v*p, pan, delay, a, dur);
      const key = (n, v, delay=0, length=2.1) => this._key(hz(n), v*p, pan, delay, length);
      const jitter = rand(.88,1.13);
      switch (name) {
        case 'move': key(31,.048,0,.38); break;
        case 'select': key(24,.058,0,1.1); key(31,.042,.12,1.7); break;
        case 'step':
          this.foot *= -1;
          air((410 + this.foot*57)*jitter, .86, .15);
          air(2450*jitter, .28, .11, .009, rand(.02,.05));
          tone(112*jitter, 68, .061, .13);
          this._contact(p,pan,jitter);
          break;
        case 'jump':
          air(690*jitter, .68, .34, .063);
          air(1890, .31, .22, .018);
          tone(86, 142, .049, .2);
          break;
        case 'land':
          air(226*jitter, 1.42, .36);
          air(1640*jitter, .54, .24, .015, .038);
          tone(103*jitter, 39, .14, .33);
          this._contact(p*1.55,pan,jitter);
          break;
        case 'splash':
          air(310,1.3,1.14,.057);
          air(2020,.74,.75,.11);
          for (let i = 0; i < 6; i++) {
            const f = rand(280, 800);
            tone(f, f*1.3, .025, rand(.08,.17), .013, rand(.12,.53));
          }
          break;
        case 'death':
          tone(94,31,.13,1.64,.07,0,this.bow);
          tone(151,49,.043,1.25,.15);
          air(127,.9,1.8,.16);
          break;
        case 'revive': air(840,.3,1.1,.33); key(19,.043,.16); key(26,.034,.37); break;
        case 'pulse':
          air(900,.45,.68,.066);
          tone(144, 52, .097, .74, .019);
          key(24,.073,.02,2.1);
          key(36,.037,.16,2.5);
          this._tone(hz(31),hz(31),.025*p,-.6*pan,.43,.08,1.5);
          break;
        case 'activate':
          tone(79,73,.13,.68,.022,0,this.bow);
          air(462,1.1,.29);
          key(19,.068,.08); key(26,.061,.24); key(31,.047,.49);
          break;
        case 'click':
          air(1450,1.04,.078); air(476,.79,.14,.003,.054);
          tone(431*jitter,244,.065,.10);
          break;
        case 'rumble':
          air(132,1.34,2.1,.22);
          tone(68,35,.11,1.8,.18,0,this.bow);
          for (let i=0; i<5; i++) air(rand(260,620),.52,.2,.008,i*.22);
          break;
        case 'scrape':
          air(415*jitter,.89,.38,.062);
          air(1800*jitter,.4,.29,.034);
          tone(114*jitter,94,.038,.33,.052,0,this.bow);
          break;
        case 'chime': key(31,.063); key(38,.045,.15); break;
        case 'tone1': case 'tone2': case 'tone3': {
          // The puzzle keeps exact fifths across repeats, with a tiny water
          // transient just before the glass rings. D4, A4, E5.
          const n = {tone1:24, tone2:31, tone3:38}[name];
          const f = hz(n);
          tone(f*.71, f, .052, .12, .013);
          air(2120,.21,.101,.009);
          key(n,.11,.024,1.78);
          tone(f*3.02, f*3.01, .011, .59, .021,.039);
          break;
        }
        case 'wrong':
          tone(hz(19), hz(15), .078, .45, .013, 0, this.bow);
          tone(hz(13), hz(9), .076, .81, .018, .164, this.felt);
          air(250,.47,.65,.02);
          break;
        case 'finish':
          [0,12,19,24,26,31,36].forEach((n,i) => key(n,.087-.006*i, i*.34,6.5));
          break;
        case 'collect': key(26,.066); key(31,.05,.17); key(38,.031,.32); break;
        case 'flap':
          for (let i=0; i<3; i++) air(740*jitter,.57-.09*i,.29,.06,i*.18);
          break;
        case 'bell':
          key(12,.092,0,6);
          tone(349,348,.036,3.8,.016);
          tone(602,600,.023,2.6,.007);
          air(1380,.44,.18);
          break;
      }
    }
  }
  window.TideAudio = TideAudio;
})();
