// Procedural Web Audio API synthesizer for cozy winter soundscapes, 3D spatialized prop impacts, and tactile plow feedback
import { HIGH_SPEED_COLLISION_THRESHOLD, type SpatialPose3D } from '../game/logic';
import type { ObstacleDef } from '../game/types';

export interface SpatialAudioPosition {
  x: number;
  y: number;
  z: number;
}

export type ImpactSoundKind = ObstacleDef['kind'] | 'boundary';

export interface ImpactAudioRecord {
  kind: ImpactSoundKind;
  soundType: 'clunk' | 'grumble';
  spatialized: boolean;
  highSpeed: boolean;
  panApprox: number;
  x: number;
  z: number;
}

const PENTATONIC_FREQS = [
  261.63, // C4
  293.66, // D4
  329.63, // E4
  392.0,  // G4
  440.0,  // A4
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
];

export class CozyAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private scrapeSource: AudioBufferSourceNode | null = null;
  private scrapeFilter: BiquadFilterNode | null = null;
  private scrapeGain: GainNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private listenerPose: SpatialPose3D | null = null;
  private lastImpactRecord: ImpactAudioRecord | null = null;
  private muted = false;
  private unlocked = false;
  private lastChimeTime = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);
      this.setupContinuousLoops();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    if (this.listenerPose) {
      this.applyListenerPose(this.listenerPose);
    }
  }

  public getLastImpactRecord(): ImpactAudioRecord | null {
    return this.lastImpactRecord;
  }

  public updateSpatialListener(pose: SpatialPose3D): void {
    this.listenerPose = pose;
    if (this.ctx && this.unlocked) {
      this.applyListenerPose(pose);
    }
  }

  private applyListenerPose(pose: SpatialPose3D): void {
    if (!this.ctx) return;
    const listener = this.ctx.listener;
    const t = this.ctx.currentTime;
    if (listener.positionX) {
      listener.positionX.setValueAtTime(pose.x, t);
      listener.positionY.setValueAtTime(pose.y, t);
      listener.positionZ.setValueAtTime(pose.z, t);
      listener.forwardX.setValueAtTime(pose.forwardX, t);
      listener.forwardY.setValueAtTime(pose.forwardY, t);
      listener.forwardZ.setValueAtTime(pose.forwardZ, t);
      listener.upX.setValueAtTime(pose.upX, t);
      listener.upY.setValueAtTime(pose.upY, t);
      listener.upZ.setValueAtTime(pose.upZ, t);
    } else if (typeof listener.setPosition === 'function') {
      listener.setPosition(pose.x, pose.y, pose.z);
      listener.setOrientation(
        pose.forwardX,
        pose.forwardY,
        pose.forwardZ,
        pose.upX,
        pose.upY,
        pose.upZ,
      );
    }
  }

  private computePanApprox(pos?: SpatialAudioPosition): number {
    if (!pos || !this.listenerPose) return 0;
    const dx = pos.x - this.listenerPose.x;
    const dz = pos.z - this.listenerPose.z;
    const len = Math.hypot(dx, dz) || 1;
    // Screen right vector = forward x up (horizontal plane: (-fz, fx))
    const rx = -this.listenerPose.forwardZ;
    const rz = this.listenerPose.forwardX;
    const rLen = Math.hypot(rx, rz) || 1;
    return Math.max(-1, Math.min(1, (dx / len) * (rx / rLen) + (dz / len) * (rz / rLen)));
  }

  private createSpatialOutput(pos?: SpatialAudioPosition): AudioNode | null {
    if (!this.ctx || !this.masterGain) return null;
    if (!pos || typeof this.ctx.createPanner !== 'function') {
      return this.masterGain;
    }
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 7.0;
    panner.maxDistance = 120;
    panner.rolloffFactor = 1.25;
    panner.coneInnerAngle = 360;
    panner.coneOuterAngle = 360;

    const t = this.ctx.currentTime;
    if (panner.positionX) {
      panner.positionX.setValueAtTime(pos.x, t);
      panner.positionY.setValueAtTime(pos.y, t);
      panner.positionZ.setValueAtTime(pos.z, t);
    } else if (typeof panner.setPosition === 'function') {
      panner.setPosition(pos.x, pos.y, pos.z);
    }
    panner.connect(this.masterGain);
    return panner;
  }

  private setupContinuousLoops(): void {
    if (!this.ctx || !this.masterGain) return;

    // Warm low-pass filtered truck hum (triangle + soft sub)
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 180;
    this.engineFilter.Q.value = 1.2;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 58;

    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 29;

    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.7;

    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(subGain);
    subGain.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOsc.start();
    this.engineSubOsc.start();

    // Filtered noise buffer for snow plowing crunch/scrape
    const sampleRate = this.ctx.sampleRate;
    const bufferLen = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferLen, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferLen; i++) {
      const white = Math.random() * 2 - 1;
      // Soft pink-ish snow crunch texture
      data[i] = (lastOut + 0.08 * white) / 1.08;
      lastOut = data[i];
      data[i] *= 2.8;
    }
    this.noiseBuffer = buffer;

    this.scrapeSource = this.ctx.createBufferSource();
    this.scrapeSource.buffer = buffer;
    this.scrapeSource.loop = true;

    this.scrapeFilter = this.ctx.createBiquadFilter();
    this.scrapeFilter.type = 'bandpass';
    this.scrapeFilter.frequency.value = 850;
    this.scrapeFilter.Q.value = 0.85;

    this.scrapeGain = this.ctx.createGain();
    this.scrapeGain.gain.value = 0;

    this.scrapeSource.connect(this.scrapeFilter);
    this.scrapeFilter.connect(this.scrapeGain);
    this.scrapeGain.connect(this.masterGain);
    this.scrapeSource.start();

    // Blizzard wind ambience loop
    this.windSource = this.ctx.createBufferSource();
    this.windSource.buffer = buffer;
    this.windSource.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 2.6;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;

    this.windSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    this.windSource.start();
  }

  public updateContinuous(
    speedRatio: number,
    plowingIntensity: number,
    isBoosting: boolean,
    active: boolean,
    stormIntensity = 0,
    isUfo = false,
  ): void {
    if (!this.ctx || !this.unlocked || !this.engineGain || !this.engineOsc || !this.engineSubOsc || !this.engineFilter || !this.scrapeGain || !this.scrapeFilter) {
      return;
    }
    const t = this.ctx.currentTime;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.08);
      this.scrapeGain.gain.setTargetAtTime(0, t, 0.06);
      this.windGain?.gain.setTargetAtTime(0, t, 0.12);
      return;
    }

    const clampSpeed = Math.max(0, Math.min(1.5, speedRatio));
    if (isUfo) {
      const warble = Math.sin(t * 7.5) * 9;
      const baseFreq = 112 + clampSpeed * 68 + (isBoosting ? 46 : 0) + warble;
      this.engineOsc.frequency.setTargetAtTime(baseFreq, t, 0.06);
      this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 1.5, t, 0.06);
      this.engineFilter.frequency.setTargetAtTime(360 + clampSpeed * 320, t, 0.08);
      this.engineGain.gain.setTargetAtTime(0.042 + clampSpeed * 0.032, t, 0.08);
    } else {
      const baseFreq = 52 + clampSpeed * 42 + (isBoosting ? 24 : 0);
      this.engineOsc.frequency.setTargetAtTime(baseFreq, t, 0.06);
      this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.06);
      this.engineFilter.frequency.setTargetAtTime(160 + clampSpeed * 220 + (isBoosting ? 180 : 0), t, 0.08);
      this.engineGain.gain.setTargetAtTime(0.055 + clampSpeed * 0.045, t, 0.08);
    }

    const plowAmt = Math.max(0, Math.min(1, plowingIntensity));
    this.scrapeGain.gain.setTargetAtTime(plowAmt * 0.24, t, 0.04);
    this.scrapeFilter.frequency.setTargetAtTime(680 + clampSpeed * 520, t, 0.05);

    if (this.windGain && this.windFilter) {
      const storm = Math.max(0, Math.min(1, stormIntensity));
      const gust = 0.5 + 0.5 * Math.sin(t * 1.45);
      this.windGain.gain.setTargetAtTime(storm * (0.045 + gust * 0.065), t, 0.18);
      this.windFilter.frequency.setTargetAtTime(280 + storm * 240 + gust * 140, t, 0.15);
    }
  }

  public silenceLoops(): void {
    this.updateContinuous(0, 0, false, false, 0);
  }

  public playSnowChime(comboStreak: number, comboMultiplier: number): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.unlocked) return;
    const now = this.ctx.currentTime;
    if (now - this.lastChimeTime < 0.075) return;
    this.lastChimeTime = now;

    const noteIdx = Math.min(
      PENTATONIC_FREQS.length - 1,
      Math.floor(comboStreak / 2) % PENTATONIC_FREQS.length,
    );
    const baseFreq = PENTATONIC_FREQS[noteIdx] * (1 + (Math.random() - 0.5) * 0.02);

    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(baseFreq * 2, now);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.value = 0.16 + Math.min(0.2, comboMultiplier * 0.025);

    const vol = 0.12 + Math.min(0.08, comboMultiplier * 0.01);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);

    osc.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.26);
    overtone.stop(now + 0.26);
  }

  public playHeavyDriftBurst(): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.unlocked) return;
    const now = this.ctx.currentTime;

    // Warm sub thump
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.16);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.21);

    // Crisp sparkle accent
    const bell = this.ctx.createOscillator();
    const bellGain = this.ctx.createGain();
    bell.type = 'triangle';
    bell.frequency.setValueAtTime(880 + Math.random() * 120, now);
    bellGain.gain.setValueAtTime(0.11, now);
    bellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    bell.connect(bellGain);
    bellGain.connect(this.masterGain);
    bell.start(now);
    bell.stop(now + 0.24);
  }

  public playComboTierUp(multiplier: number): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.unlocked) return;
    const now = this.ctx.currentTime;
    const root = 392 * (1 + (multiplier - 2) * 0.08);
    const intervals = [1, 1.25, 1.5];
    intervals.forEach((ratio, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.045;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(root * ratio, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.unlocked) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.05;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.16, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public playUpgrade(): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.unlocked) return;
    const now = this.ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.06;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  public playBump(pos?: SpatialAudioPosition, impactSpeed = 0): void {
    this.playPropImpact('boundary', pos, impactSpeed);
  }

  public playHorn(): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.unlocked) return;
    const now = this.ctx.currentTime;
    [349.23, 440.0].forEach((freq) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
      gain.gain.setValueAtTime(0.13, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.35);
    });
  }

  public playVictory(): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.unlocked) return;
    const now = this.ctx.currentTime;
    const chord = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
    chord.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.07;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.78);
    });
  }

  public playRescueComplete(): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.unlocked) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.19, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playUfoPulse(): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.unlocked) return;
    const now = this.ctx.currentTime;

    const sweep = this.ctx.createOscillator();
    const sweepGain = this.ctx.createGain();
    sweep.type = 'sine';
    sweep.frequency.setValueAtTime(920, now);
    sweep.frequency.exponentialRampToValueAtTime(240, now + 0.36);
    sweepGain.gain.setValueAtTime(0.001, now);
    sweepGain.gain.exponentialRampToValueAtTime(0.24, now + 0.025);
    sweepGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    sweep.connect(sweepGain);
    sweepGain.connect(this.masterGain);
    sweep.start(now);
    sweep.stop(now + 0.4);

    [587.33, 880, 1174.66].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.04;
      const shimmer = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(freq, t);
      shimmer.frequency.exponentialRampToValueAtTime(freq * 1.25, t + 0.22);
      sGain.gain.setValueAtTime(0.001, t);
      sGain.gain.exponentialRampToValueAtTime(0.11, t + 0.015);
      sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      shimmer.connect(sGain);
      sGain.connect(this.masterGain);
      shimmer.start(t);
      shimmer.stop(t + 0.27);
    });
  }

  public playCrash(): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.unlocked) return;
    const now = this.ctx.currentTime;
    // Punchy low impact + descending brittle crunch
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.24);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);

    const clank = this.ctx.createOscillator();
    const clankGain = this.ctx.createGain();
    clank.type = 'square';
    clank.frequency.setValueAtTime(310, now);
    clank.frequency.exponentialRampToValueAtTime(95, now + 0.14);
    clankGain.gain.setValueAtTime(0.11, now);
    clankGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    clank.connect(clankGain);
    clankGain.connect(this.masterGain);
    clank.start(now);
    clank.stop(now + 0.16);
  }

  public playDefeat(): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.unlocked) return;
    const now = this.ctx.currentTime;
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.12;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  public playPropImpact(
    kind: ImpactSoundKind,
    pos?: SpatialAudioPosition,
    impactSpeed = 0,
  ): void {
    const absSpeed = Math.abs(impactSpeed);
    const isHighSpeed = absSpeed >= HIGH_SPEED_COLLISION_THRESHOLD;
    const soundType: 'clunk' | 'grumble' = kind === 'cabin' ? 'grumble' : 'clunk';

    this.lastImpactRecord = {
      kind,
      soundType,
      spatialized: Boolean(pos),
      highSpeed: isHighSpeed,
      panApprox: this.computePanApprox(pos),
      x: pos?.x ?? 0,
      z: pos?.z ?? 0,
    };

    if (!this.ctx || !this.masterGain || this.muted || !this.unlocked) return;
    const out = this.createSpatialOutput(pos);
    if (!out) return;

    const now = this.ctx.currentTime;
    const speedGain = Math.min(1.55, 0.78 + absSpeed * 0.085);

    if (kind === 'lamp') {
      // Metallic pole hollow CLUNK + resonant ring
      const thud = this.ctx.createOscillator();
      const thudGain = this.ctx.createGain();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(160 * (isHighSpeed ? 1.15 : 1), now);
      thud.frequency.exponentialRampToValueAtTime(58, now + 0.14);
      thudGain.gain.setValueAtTime(0.24 * speedGain, now);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      thud.connect(thudGain);
      thudGain.connect(out);
      thud.start(now);
      thud.stop(now + 0.17);

      const partials = [420, 695, 1140];
      partials.forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.94, now + 0.28);
        g.gain.setValueAtTime((0.12 / (idx + 1)) * speedGain, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.3 - idx * 0.04);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.32);
      });
      return;
    }

    if (kind === 'boulder') {
      // Heavy granite stone CLUNK + low gravel crunch
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(112, now);
      sub.frequency.exponentialRampToValueAtTime(32, now + 0.24);
      subGain.gain.setValueAtTime(0.32 * speedGain, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      sub.connect(subGain);
      subGain.connect(out);
      sub.start(now);
      sub.stop(now + 0.27);

      const knock = this.ctx.createOscillator();
      const knockGain = this.ctx.createGain();
      knock.type = 'square';
      knock.frequency.setValueAtTime(205, now);
      knock.frequency.exponentialRampToValueAtTime(72, now + 0.11);
      knockGain.gain.setValueAtTime(0.1 * speedGain, now);
      knockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      knock.connect(knockGain);
      knockGain.connect(out);
      knock.start(now);
      knock.stop(now + 0.13);

      this.playFilteredNoiseBurst(out, 360, 1.4, 0.16, 0.22 * speedGain);
      return;
    }

    if (kind === 'pine') {
      // Hollow timber trunk CLUNK + snow-needle shake rustle
      const wood = this.ctx.createOscillator();
      const woodGain = this.ctx.createGain();
      wood.type = 'triangle';
      wood.frequency.setValueAtTime(190, now);
      wood.frequency.exponentialRampToValueAtTime(74, now + 0.16);
      woodGain.gain.setValueAtTime(0.24 * speedGain, now);
      woodGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      wood.connect(woodGain);
      woodGain.connect(out);
      wood.start(now);
      wood.stop(now + 0.19);

      const timber = this.ctx.createOscillator();
      const timberGain = this.ctx.createGain();
      timber.type = 'sine';
      timber.frequency.setValueAtTime(315, now);
      timber.frequency.exponentialRampToValueAtTime(140, now + 0.09);
      timberGain.gain.setValueAtTime(0.14 * speedGain, now);
      timberGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      timber.connect(timberGain);
      timberGain.connect(out);
      timber.start(now);
      timber.stop(now + 0.12);

      this.playFilteredNoiseBurst(out, 1650, 0.9, 0.24, 0.16 * speedGain);
      return;
    }

    if (kind === 'snowman') {
      // Soft packed-snow SPLAT/CLUNK + wooden hat pop
      const thump = this.ctx.createOscillator();
      const thumpGain = this.ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(135, now);
      thump.frequency.exponentialRampToValueAtTime(48, now + 0.16);
      thumpGain.gain.setValueAtTime(0.2 * speedGain, now);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      thump.connect(thumpGain);
      thumpGain.connect(out);
      thump.start(now);
      thump.stop(now + 0.19);

      const pop = this.ctx.createOscillator();
      const popGain = this.ctx.createGain();
      pop.type = 'triangle';
      pop.frequency.setValueAtTime(340, now + 0.03);
      pop.frequency.exponentialRampToValueAtTime(155, now + 0.14);
      popGain.gain.setValueAtTime(0.12 * speedGain, now + 0.03);
      popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      pop.connect(popGain);
      popGain.connect(out);
      pop.start(now + 0.03);
      pop.stop(now + 0.17);

      this.playFilteredNoiseBurst(out, 540, 0.85, 0.2, 0.22 * speedGain);
      return;
    }

    if (kind === 'fence') {
      // Crisp double wooden CLACK-CLUNK
      [0, 0.042].forEach((offset, i) => {
        if (!this.ctx) return;
        const t = now + offset;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(i === 0 ? 290 : 420, t);
        osc.frequency.exponentialRampToValueAtTime(i === 0 ? 110 : 165, t + 0.09);
        g.gain.setValueAtTime(0.19 * speedGain, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
        osc.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.11);
      });
      this.playFilteredNoiseBurst(out, 1100, 1.4, 0.11, 0.16 * speedGain);
      return;
    }

    if (kind === 'cabin') {
      // Heavy timber wall thud + spatialized neighbor grumble
      const wall = this.ctx.createOscillator();
      const wallGain = this.ctx.createGain();
      wall.type = 'triangle';
      wall.frequency.setValueAtTime(92, now);
      wall.frequency.exponentialRampToValueAtTime(35, now + 0.18);
      wallGain.gain.setValueAtTime(0.28 * speedGain, now);
      wallGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      wall.connect(wallGain);
      wallGain.connect(out);
      wall.start(now);
      wall.stop(now + 0.21);

      this.playNeighborGrumble(pos, isHighSpeed, out);
      return;
    }

    if (kind === 'car') {
      // Metallic fender CLUNK + double stranded-car alarm chirp
      const bodyHit = this.ctx.createOscillator();
      const bodyGain = this.ctx.createGain();
      bodyHit.type = 'triangle';
      bodyHit.frequency.setValueAtTime(145, now);
      bodyHit.frequency.exponentialRampToValueAtTime(52, now + 0.17);
      bodyGain.gain.setValueAtTime(0.26 * speedGain, now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      bodyHit.connect(bodyGain);
      bodyGain.connect(out);
      bodyHit.start(now);
      bodyHit.stop(now + 0.2);

      [0.05, 0.2].forEach((delay) => {
        if (!this.ctx) return;
        const t = now + delay;
        const chirp = this.ctx.createOscillator();
        const chirpGain = this.ctx.createGain();
        chirp.type = 'sawtooth';
        chirp.frequency.setValueAtTime(585, t);
        chirpGain.gain.setValueAtTime(0.001, t);
        chirpGain.gain.exponentialRampToValueAtTime(0.11 * speedGain, t + 0.012);
        chirpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
        chirp.connect(chirpGain);
        chirpGain.connect(out);
        chirp.start(t);
        chirp.stop(t + 0.11);
      });
      return;
    }

    // Default guardrail / boundary bump
    const bumpOsc = this.ctx.createOscillator();
    const bumpGain = this.ctx.createGain();
    bumpOsc.type = 'triangle';
    bumpOsc.frequency.setValueAtTime(115, now);
    bumpOsc.frequency.exponentialRampToValueAtTime(44, now + 0.12);
    bumpGain.gain.setValueAtTime(0.2 * speedGain, now);
    bumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    bumpOsc.connect(bumpGain);
    bumpGain.connect(out);
    bumpOsc.start(now);
    bumpOsc.stop(now + 0.15);
  }

  private playFilteredNoiseBurst(
    destination: AudioNode,
    centerFreq: number,
    q: number,
    duration: number,
    peakGain: number,
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, now);
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(Math.min(0.42, peakGain), now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(destination);

    src.start(now, Math.random() * 0.8, duration + 0.02);
    src.stop(now + duration + 0.03);
  }

  public playNeighborGrumble(
    pos?: SpatialAudioPosition,
    angry = false,
    existingOutput?: AudioNode,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.unlocked) return;
    const out = existingOutput ?? this.createSpatialOutput(pos);
    if (!out) return;

    const now = this.ctx.currentTime;

    // 3-4 quick grumpy vocal syllables ("¡Eh, oye, ay!") through a resonant formant bandpass
    const syllables = angry
      ? [
          { delay: 0.02, startF: 235, endF: 175, dur: 0.11, formant: 940 },
          { delay: 0.14, startF: 215, endF: 155, dur: 0.12, formant: 820 },
          { delay: 0.28, startF: 185, endF: 120, dur: 0.16, formant: 680 },
          { delay: 0.45, startF: 150, endF: 96, dur: 0.24, formant: 520 },
        ]
      : [
          { delay: 0.02, startF: 215, endF: 165, dur: 0.11, formant: 860 },
          { delay: 0.15, startF: 195, endF: 145, dur: 0.12, formant: 720 },
          { delay: 0.3, startF: 160, endF: 108, dur: 0.22, formant: 560 },
        ];

    const peak = angry ? 0.34 : 0.28;
    syllables.forEach((s) => {
      if (!this.ctx) return;
      const t = now + s.delay;
      const osc = this.ctx.createOscillator();
      const formantFilter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(s.startF, t);
      osc.frequency.exponentialRampToValueAtTime(s.endF, t + s.dur);

      formantFilter.type = 'bandpass';
      formantFilter.frequency.setValueAtTime(s.formant, t);
      formantFilter.frequency.exponentialRampToValueAtTime(s.formant * 0.72, t + s.dur);
      formantFilter.Q.value = 3.2;

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(peak, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + s.dur);

      osc.connect(formantFilter);
      formantFilter.connect(gain);
      gain.connect(out);

      osc.start(t);
      osc.stop(t + s.dur + 0.02);
    });
  }

  public dispose(): void {
    this.silenceLoops();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
