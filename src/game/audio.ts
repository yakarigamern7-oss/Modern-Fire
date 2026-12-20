import type { MapId, WeaponId } from './types.ts';

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientNode: AudioBufferSourceNode | null = null;
  private musicInterval: number | null = null;
  private muted = false;
  private masterVol = 0.8;
  private sfxVol = 0.9;
  private musicVol = 0.25;
  private unlocked = false;

  unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Build reusable white noise buffer
      const length = this.ctx.sampleRate * 1.5;
      const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      this.applyVolumes();
      this.unlocked = true;
    } catch {
      // Web Audio unsupported
    }
  }

  configure(opts: { master: number; sfx: number; music: number; muted: boolean }): void {
    this.masterVol = opts.master;
    this.sfxVol = opts.sfx;
    this.musicVol = opts.music;
    this.muted = opts.muted;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.musicVol, now, 0.06);
  }

  updateListener(x: number, y: number, z: number, fx: number, fz: number): void {
    if (!this.ctx || !this.ctx.listener) return;
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.value = x;
      l.positionY.value = y;
      l.positionZ.value = z;
      l.forwardX.value = fx;
      l.forwardY.value = 0;
      l.forwardZ.value = fz;
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    }
  }

  playShot(weaponId: WeaponId, spatialPos?: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    let dest: AudioNode = this.sfxGain;
    let panner: PannerNode | null = null;
    if (spatialPos && this.ctx.createPanner) {
      panner = this.ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 5;
      panner.maxDistance = 120;
      panner.rolloffFactor = 1.4;
      panner.positionX.value = spatialPos.x;
      panner.positionY.value = spatialPos.y;
      panner.positionZ.value = spatialPos.z;
      panner.connect(this.sfxGain);
      dest = panner;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();

    let dur = 0.14;
    let freq = 180;
    let cutoff = 1800;
    let gainVal = 0.42;

    if (weaponId === 'ak47') {
      dur = 0.16;
      freq = 155;
      cutoff = 1550;
      gainVal = 0.48;
    } else if (weaponId === 'mp5') {
      dur = 0.085;
      freq = 240;
      cutoff = 2400;
      gainVal = 0.28;
    } else if (weaponId === 'r870') {
      dur = 0.27;
      freq = 92;
      cutoff = 1120;
      gainVal = 0.68;
    } else if (weaponId === 'm24') {
      dur = 0.36;
      freq = 110;
      cutoff = 1700;
      gainVal = 0.72;
    } else if (weaponId === 'glock17') {
      dur = 0.1;
      freq = 285;
      cutoff = 2200;
      gainVal = 0.3;
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + dur);

    env.gain.setValueAtTime(gainVal, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + dur * 0.65);
    oscGain.gain.setValueAtTime(gainVal * 0.75, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.7);

    noise.connect(filter);
    filter.connect(env);
    env.connect(dest);

    osc.connect(oscGain);
    oscGain.connect(dest);

    noise.start(now);
    noise.stop(now + dur + 0.02);
    osc.start(now);
    osc.stop(now + dur + 0.02);

    if (panner) {
      window.setTimeout(() => {
        try {
          panner?.disconnect();
        } catch {
          // ignore
        }
      }, Math.ceil((dur + 0.25) * 1000));
    }
  }

  playFootstep(sprinting: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(sprinting ? 460 : 320, now);
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(sprinting ? 0.11 : 0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.08);
  }

  playHitmarker(headshot: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = headshot ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(headshot ? 1450 : 920, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 1980 : 480, now + 0.07);
    g.gain.setValueAtTime(headshot ? 0.26 : 0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playKillConfirm(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [660, 880, 1175];
    notes.forEach((n, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(n, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  playReload(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.28, 0.62].forEach((offset, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      const t = now + offset;
      osc.frequency.setValueAtTime(idx === 2 ? 520 : 340, t);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.04);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.05);
    });
  }

  playPickup(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.11);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playUiClick(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.035);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  playVehicleImpact(spatialPos?: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    let dest: AudioNode = this.sfxGain;
    let panner: PannerNode | null = null;
    if (spatialPos && this.ctx.createPanner) {
      panner = this.ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.refDistance = 6;
      panner.maxDistance = 90;
      panner.positionX.value = spatialPos.x;
      panner.positionY.value = spatialPos.y;
      panner.positionZ.value = spatialPos.z;
      panner.connect(this.sfxGain);
      dest = panner;
    }
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.24);
    og.gain.setValueAtTime(0.55, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(og);
    og.connect(dest);
    osc.start(now);
    osc.stop(now + 0.27);

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, now);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.32, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    n.connect(lp);
    lp.connect(ng);
    ng.connect(dest);
    n.start(now);
    n.stop(now + 0.22);

    if (panner) {
      window.setTimeout(() => {
        try { panner?.disconnect(); } catch { /* ignore */ }
      }, 450);
    }
  }

  playCarHorn(spatialPos?: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    let dest: AudioNode = this.sfxGain;
    let panner: PannerNode | null = null;
    if (spatialPos && this.ctx.createPanner) {
      panner = this.ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.refDistance = 7;
      panner.maxDistance = 85;
      panner.positionX.value = spatialPos.x;
      panner.positionY.value = spatialPos.y;
      panner.positionZ.value = spatialPos.z;
      panner.connect(this.sfxGain);
      dest = panner;
    }
    [392, 494].forEach((f) => {
      if (!this.ctx) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      o.connect(lp);
      lp.connect(g);
      g.connect(dest);
      o.start(now);
      o.stop(now + 0.36);
    });
    if (panner) {
      window.setTimeout(() => {
        try { panner?.disconnect(); } catch { /* ignore */ }
      }, 500);
    }
  }

  startAmbience(mapId: MapId): void {
    this.stopAmbience();
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value =
      mapId === 'island' ? 280 : mapId === 'desert' ? 420 : mapId === 'forest' ? 540 : 180;
    filter.Q.value = 0.7;

    const g = this.ctx.createGain();
    g.gain.value = 0.065;

    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    src.start();
    this.ambientNode = src;
  }

  stopAmbience(): void {
    if (this.ambientNode) {
      try {
        this.ambientNode.stop();
        this.ambientNode.disconnect();
      } catch {
        // ignore
      }
      this.ambientNode = null;
    }
  }

  startLobbyMusic(): void {
    if (this.musicInterval !== null || !this.ctx || !this.musicGain) return;
    const chords = [
      [110, 164.81, 220],
      [98, 146.83, 196],
      [87.31, 130.81, 174.61],
      [98, 146.83, 220],
    ];
    let step = 0;
    const playBar = () => {
      if (!this.ctx || !this.musicGain || this.muted) return;
      const now = this.ctx.currentTime;
      const notes = chords[step % chords.length];
      step++;
      notes.forEach((freq) => {
        if (!this.ctx || !this.musicGain) return;
        const osc = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        lp.type = 'lowpass';
        lp.frequency.value = 380;
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.045, now + 0.6);
        g.gain.exponentialRampToValueAtTime(0.001, now + 3.2);
        osc.connect(lp);
        lp.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 3.3);
      });
    };
    playBar();
    this.musicInterval = window.setInterval(playBar, 3400);
  }

  stopLobbyMusic(): void {
    if (this.musicInterval !== null) {
      window.clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
  }
}

export const gameAudio = new GameAudioEngine();
