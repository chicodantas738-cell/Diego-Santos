import { EQ_FREQUENCIES, clampGainDb } from './eqLogic';

export class StudioAudioEngine {
  private audioEl: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private preampNode: GainNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private splitter: ChannelSplitterNode | null = null;
  private analyserL: AnalyserNode | null = null;
  private analyserR: AnalyserNode | null = null;

  private eqGains: number[] = new Array(10).fill(0);
  private eqEnabled = true;
  private preampDb = 0;
  private volume = 0.85;

  private freqBuffer = new Uint8Array(1024);
  private timeBuffer = new Uint8Array(2048);
  private leftTimeBuffer = new Uint8Array(512);
  private rightTimeBuffer = new Uint8Array(512);

  constructor() {
    this.audioEl = new Audio();
    this.audioEl.preload = 'metadata';
    this.audioEl.crossOrigin = 'anonymous';
    this.audioEl.volume = 1;
  }

  public get element(): HTMLAudioElement {
    return this.audioEl;
  }

  public ensureGraph(): {
    context: AudioContext;
    analyser: AnalyserNode;
    outputNode: AudioNode;
  } {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.sourceNode = this.ctx.createMediaElementSource(this.audioEl);

      this.preampNode = this.ctx.createGain();
      this.preampNode.gain.value = this.dbToLinear(this.eqEnabled ? this.preampDb : 0);

      // 10 real BiquadFilterNode bands in series
      this.filters = EQ_FREQUENCIES.map((freq, idx) => {
        const filter = this.ctx!.createBiquadFilter();
        if (idx === 0) filter.type = 'lowshelf';
        else if (idx === EQ_FREQUENCIES.length - 1) filter.type = 'highshelf';
        else filter.type = 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1.4;
        filter.gain.value = this.eqEnabled ? this.eqGains[idx] : 0;
        return filter;
      });

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.audioEl.volume = 1;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.62;
      this.analyser.minDecibels = -90;
      this.analyser.maxDecibels = -10;

      this.splitter = this.ctx.createChannelSplitter(2);
      this.analyserL = this.ctx.createAnalyser();
      this.analyserL.fftSize = 512;
      this.analyserL.smoothingTimeConstant = 0.62;
      this.analyserR = this.ctx.createAnalyser();
      this.analyserR.fftSize = 512;
      this.analyserR.smoothingTimeConstant = 0.62;

      // Wire signal chain: source -> preamp -> 10 EQ filters -> masterGain -> analyser -> destination
      let prevNode: AudioNode = this.sourceNode;
      prevNode.connect(this.preampNode);
      prevNode = this.preampNode;
      for (const f of this.filters) {
        prevNode.connect(f);
        prevNode = f;
      }
      prevNode.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      // Stereo L/R tap for classic dual-needle VU & 7-meter
      this.masterGain.connect(this.splitter);
      this.splitter.connect(this.analyserL, 0);
      this.splitter.connect(this.analyserR, 1);

      this.freqBuffer = new Uint8Array(this.analyser.frequencyBinCount);
      this.timeBuffer = new Uint8Array(this.analyser.fftSize);
      this.leftTimeBuffer = new Uint8Array(this.analyserL.fftSize);
      this.rightTimeBuffer = new Uint8Array(this.analyserR.fftSize);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    return {
      context: this.ctx,
      analyser: this.analyser!,
      outputNode: this.masterGain!,
    };
  }

  private dbToLinear(db: number): number {
    return Math.pow(10, db / 20);
  }

  public async resumeContext(): Promise<void> {
    this.ensureGraph();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  public setEqGains(gains: number[], enabled: boolean, preampDb: number): void {
    this.eqGains = gains.map(clampGainDb);
    this.eqEnabled = enabled;
    this.preampDb = clampGainDb(preampDb);

    if (this.ctx && this.filters.length === 10 && this.preampNode) {
      const now = this.ctx.currentTime;
      this.preampNode.gain.setTargetAtTime(
        this.dbToLinear(this.eqEnabled ? this.preampDb : 0),
        now,
        0.015
      );
      this.filters.forEach((filter, idx) => {
        const target = this.eqEnabled ? this.eqGains[idx] : 0;
        filter.gain.setTargetAtTime(target, now, 0.015);
      });
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.audioEl.volume = 1;
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
    } else {
      this.audioEl.volume = this.volume;
    }
  }

  public getEqReadout(): { filtersActive: boolean; gains: number[] } {
    return {
      filtersActive: this.eqEnabled,
      gains: this.filters.length === 10 ? this.filters.map((f) => f.gain.value) : [...this.eqGains],
    };
  }

  public getSampleRate(): number {
    return this.ctx?.sampleRate ?? 44100;
  }

  public getAnalysisFrame(): {
    freqData: Uint8Array;
    timeData: Uint8Array;
    rmsLeft: number;
    rmsRight: number;
    sampleRate: number;
  } {
    if (!this.analyser || !this.analyserL || !this.analyserR) {
      this.freqBuffer.fill(0);
      this.timeBuffer.fill(128);
      return {
        freqData: this.freqBuffer,
        timeData: this.timeBuffer,
        rmsLeft: 0,
        rmsRight: 0,
        sampleRate: 44100,
      };
    }

    this.analyser.getByteFrequencyData(this.freqBuffer);
    this.analyser.getByteTimeDomainData(this.timeBuffer);
    this.analyserL.getByteTimeDomainData(this.leftTimeBuffer);
    this.analyserR.getByteTimeDomainData(this.rightTimeBuffer);

    let sumL = 0;
    let sumR = 0;
    for (let i = 0; i < this.leftTimeBuffer.length; i++) {
      const nl = (this.leftTimeBuffer[i] - 128) / 128;
      const nr = (this.rightTimeBuffer[i] - 128) / 128;
      sumL += nl * nl;
      sumR += nr * nr;
    }

    const rmsLeft = Math.min(1, Math.sqrt(sumL / this.leftTimeBuffer.length) * 2.4);
    const rmsRight = Math.min(1, Math.sqrt(sumR / this.rightTimeBuffer.length) * 2.4);

    return {
      freqData: this.freqBuffer,
      timeData: this.timeBuffer,
      rmsLeft,
      rmsRight,
      sampleRate: this.ctx?.sampleRate ?? 44100,
    };
  }
}

export const studioAudio = new StudioAudioEngine();
