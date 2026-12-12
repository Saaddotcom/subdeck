/**
 * ANALOGUE GROOVEBOX ENGINE (SUBDECK) - Audio Engine & Sound Generators
 * 100% self-contained in Web Audio API - Zero external assets or samples.
 *
 * Capabilities:
 * - Musical scale / Root note lock (Minor Pentatonic, Dorian, Phrygian, Blues, Japanese/Hirajoshi)
 * - Master DJ Filter sweep, Dub delay network with feedback damping
 * - Tape Stop FX and Subdivided Beat Stutter Rolls (8/16/32 Hz)
 * - Built-in High-Fidelity 16-bit PCM WAV Master Recorder with zero dependencies
 * - Interactive analyser ping resonance excitation
 */

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.djFilterLP = null;
    this.djFilterHP = null;
    this.limiter = null;
    this.analyser = null;

    // Master FX Send: Reverb / Space Delay
    this.delaySend = null;
    this.delayNode = null;
    this.delayFeedback = null;
    this.delayFilter = null;

    // Stutter / Roll / Tape Stop node
    this.stutterGain = null;
    this.stutterInterval = null;
    this.isTapeStopping = false;

    // Built-in WAV Master Recorder
    this.recorderNode = null;
    this.isRecording = false;
    this.recordedBuffersLeft = [];
    this.recordedBuffersRight = [];
    this.recordingStartTime = 0;

    this.isUnlocked = false;
    this.unlockedCallbacks = [];

    // Scale and Harmonic Settings
    this.rootNote = 'D';
    this.scaleMode = 'minor';
    this.scales = {
      minor: [0, 3, 5, 7, 10, 12, 15, 17],
      dorian: [0, 2, 3, 5, 7, 9, 10, 12],
      phrygian: [0, 1, 3, 5, 7, 8, 10, 12],
      blues: [0, 3, 5, 6, 7, 10, 12, 15],
      hirajoshi: [0, 2, 3, 7, 8, 12, 14, 15]
    };

    // Root frequency offsets (Octave 1 for Bass, Octave 3 for Chords/Pluck)
    this.rootFreqs = {
      'C': 32.70,
      'D': 36.71,
      'E': 41.20,
      'F': 43.65,
      'G': 49.00,
      'A': 55.00,
      'B': 61.74
    };

    // Sound definitions & meta
    this.tracks = [
      { id: 'kick', name: 'SUB KICK', key: '1', altKey: 'Q', color: 'var(--c-signal)', type: 'drum', desc: 'Sine sweep 180->42Hz + click transient' },
      { id: 'snare', name: 'CRISP SNARE', key: '2', altKey: 'W', color: 'var(--c-accent)', type: 'drum', desc: 'Dual-burst 1.8kHz BP noise + 180Hz body' },
      { id: 'hihat', name: 'CLOSED HAT', key: '3', altKey: 'E', color: 'var(--c-ink)', type: 'drum', desc: '7.8kHz HP + 10.5kHz metallic ring' },
      { id: 'openhat', name: 'OPEN SHIMMER', key: '4', altKey: 'R', color: 'var(--c-signal)', type: 'drum', desc: 'Dual chime (3.9k/5.7k) + sizzle tail' },
      { id: 'bass', name: 'ACID BASS', key: '5', altKey: 'A', color: 'var(--c-accent)', type: 'synth', desc: 'Sawtooth + Sub Octave 24dB resonant LPF' },
      { id: 'chord', name: 'DUB CHORD', key: '6', altKey: 'S', color: 'var(--c-signal)', type: 'synth', desc: '4-voice lush Rhodes minor triad/7th' },
      { id: 'pluck', name: 'NEON PLUCK', key: '7', altKey: 'D', color: 'var(--c-ink)', type: 'synth', desc: 'Harmonic bell lead + octave detune' },
      { id: 'fx', name: 'SPACE SWELL', key: '8', altKey: 'F', color: 'var(--c-signal)', type: 'fx', desc: 'Filtered noise riser + exponential sweep' }
    ];

    // Track states: mute, solo, volume
    this.trackStates = this.tracks.map(() => ({
      muted: false,
      solo: false,
      volume: 0.85,
      tone: 1.0
    }));

    // Pre-allocated noise buffers
    this.whiteNoiseBuffer = null;
    this.pinkishNoiseBuffer = null;
  }

  init() {
    if (this.ctx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContextClass();

    // Master Limiter / Compressor
    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.setValueAtTime(-2.0, this.ctx.currentTime);
    this.limiter.knee.setValueAtTime(3.0, this.ctx.currentTime);
    this.limiter.ratio.setValueAtTime(12.0, this.ctx.currentTime);
    this.limiter.attack.setValueAtTime(0.003, this.ctx.currentTime);
    this.limiter.release.setValueAtTime(0.12, this.ctx.currentTime);

    // Master Gain
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.85, this.ctx.currentTime);

    // Stutter / Tape Mute Node
    this.stutterGain = this.ctx.createGain();
    this.stutterGain.gain.setValueAtTime(1.0, this.ctx.currentTime);

    // DJ Filter
    this.djFilterLP = this.ctx.createBiquadFilter();
    this.djFilterLP.type = 'lowpass';
    this.djFilterLP.frequency.setValueAtTime(20000, this.ctx.currentTime);
    this.djFilterLP.Q.setValueAtTime(1.0, this.ctx.currentTime);

    this.djFilterHP = this.ctx.createBiquadFilter();
    this.djFilterHP.type = 'highpass';
    this.djFilterHP.frequency.setValueAtTime(20, this.ctx.currentTime);
    this.djFilterHP.Q.setValueAtTime(1.0, this.ctx.currentTime);

    // Visualizer Analyser Node
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.82;

    // Dub Delay / Space Send
    this.delaySend = this.ctx.createGain();
    this.delaySend.gain.setValueAtTime(0.25, this.ctx.currentTime);

    this.delayNode = this.ctx.createDelay(1.2);
    this.delayNode.delayTime.setValueAtTime(0.35, this.ctx.currentTime);

    this.delayFeedback = this.ctx.createGain();
    this.delayFeedback.gain.setValueAtTime(0.42, this.ctx.currentTime);

    this.delayFilter = this.ctx.createBiquadFilter();
    this.delayFilter.type = 'lowpass';
    this.delayFilter.frequency.setValueAtTime(2400, this.ctx.currentTime);

    // Route Delay network
    this.delaySend.connect(this.delayNode);
    this.delayNode.connect(this.delayFilter);
    this.delayFilter.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayFilter.connect(this.djFilterLP);

    // Set up Master Audio Graph:
    // Sources -> djFilterLP -> djFilterHP -> stutterGain -> limiter -> masterGain -> analyser -> destination
    this.djFilterLP.connect(this.djFilterHP);
    this.djFilterHP.connect(this.stutterGain);
    this.stutterGain.connect(this.limiter);
    this.limiter.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    // Setup Master Audio Recorder tap (zero distortion parallel tap)
    this._initRecorderTap();

    // Generate noise buffers
    this._createNoiseBuffers();

    if (this.ctx.state === 'running') {
      this.isUnlocked = true;
      this._fireUnlocked();
    }
  }

  _initRecorderTap() {
    // 4096 buffer size for seamless PCM tap
    if (typeof this.ctx.createScriptProcessor === 'function') {
      this.recorderNode = this.ctx.createScriptProcessor(4096, 2, 2);
    } else if (typeof this.ctx.createJavaScriptNode === 'function') {
      this.recorderNode = this.ctx.createJavaScriptNode(4096, 2, 2);
    }
    if (this.recorderNode) {
      this.recorderNode.onaudioprocess = (e) => {
        if (!this.isRecording) return;
        const left = e.inputBuffer.getChannelData(0);
        const right = e.inputBuffer.getChannelData(1);
        this.recordedBuffersLeft.push(new Float32Array(left));
        this.recordedBuffersRight.push(new Float32Array(right));
      };
      this.masterGain.connect(this.recorderNode);
      // ScriptProcessor needs destination connection in Web Audio to trigger processing
      const dummyGain = this.ctx.createGain();
      dummyGain.gain.setValueAtTime(0, this.ctx.currentTime);
      this.recorderNode.connect(dummyGain);
      dummyGain.connect(this.ctx.destination);
    }
  }

  startRecording() {
    if (!this.ctx) this.init();
    this.recordedBuffersLeft = [];
    this.recordedBuffersRight = [];
    this.isRecording = true;
    this.recordingStartTime = Date.now();
    return true;
  }

  stopRecording() {
    this.isRecording = false;
    return this.exportWavBlob();
  }

  getRecordingDurationSec() {
    if (!this.isRecording) return 0;
    return (Date.now() - this.recordingStartTime) / 1000;
  }

  exportWavBlob() {
    const numChannels = 2;
    const sampleRate = this.ctx ? this.ctx.sampleRate : 44100;

    // Merge buffers
    const totalLength = this.recordedBuffersLeft.reduce((acc, b) => acc + b.length, 0);
    if (totalLength === 0) return null;

    const mergedLeft = new Float32Array(totalLength);
    const mergedRight = new Float32Array(totalLength);
    let offset = 0;
    for (let i = 0; i < this.recordedBuffersLeft.length; i++) {
      mergedLeft.set(this.recordedBuffersLeft[i], offset);
      mergedRight.set(this.recordedBuffersRight[i], offset);
      offset += this.recordedBuffersLeft[i].length;
    }

    // Interleave into 16-bit PCM
    const buffer = new ArrayBuffer(44 + totalLength * 2 * 2);
    const view = new DataView(buffer);

    // RIFF identifier
    this._writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + totalLength * 4, true);
    this._writeString(view, 8, 'WAVE');
    this._writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true); // Subchunk1Size (16 for PCM)
    view.setUint16(20, 1, true);  // AudioFormat (1 for PCM)
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * numChannels * 2, true); // ByteRate
    view.setUint16(32, numChannels * 2, true); // BlockAlign
    view.setUint16(34, 16, true); // BitsPerSample
    this._writeString(view, 36, 'data');
    view.setUint32(40, totalLength * 4, true);

    // Write PCM samples with soft clipping limiter
    let writeOffset = 44;
    for (let i = 0; i < totalLength; i++) {
      // Left channel
      let sL = Math.max(-1, Math.min(1, mergedLeft[i]));
      view.setInt16(writeOffset, sL < 0 ? sL * 0x8000 : sL * 0x7FFF, true);
      writeOffset += 2;

      // Right channel
      let sR = Math.max(-1, Math.min(1, mergedRight[i]));
      view.setInt16(writeOffset, sR < 0 ? sR * 0x8000 : sR * 0x7FFF, true);
      writeOffset += 2;
    }

    return new Blob([view], { type: 'audio/wav' });
  }

  _writeString(view, offset, string) {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  }

  _createNoiseBuffers() {
    const bufferSize = this.ctx.sampleRate * 2;
    this.whiteNoiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = this.whiteNoiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.pinkishNoiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const pData = this.pinkishNoiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  }

  async unlock() {
    if (!this.ctx) {
      this.init();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    this.isUnlocked = (this.ctx.state === 'running');
    if (this.isUnlocked) {
      this._fireUnlocked();
    }
    return this.isUnlocked;
  }

  onUnlock(cb) {
    if (this.isUnlocked) cb();
    else this.unlockedCallbacks.push(cb);
  }

  _fireUnlocked() {
    while (this.unlockedCallbacks.length) {
      const cb = this.unlockedCallbacks.shift();
      try { cb(); } catch (e) { console.error(e); }
    }
  }

  setMasterVolume(val) {
    if (!this.masterGain) return;
    const v = Math.max(0, Math.min(1.2, val));
    this.masterGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.015);
  }

  // DJ Sweep Knob: -1 (Lowpass) to 0 (Bypass) to +1 (Highpass)
  setDJSweep(val) {
    if (!this.djFilterLP || !this.djFilterHP) return;
    const t = this.ctx.currentTime;
    if (val < -0.02) {
      const norm = Math.abs(val);
      const lpFreq = 20000 * Math.pow(250 / 20000, norm);
      this.djFilterLP.frequency.setTargetAtTime(lpFreq, t, 0.02);
      this.djFilterLP.Q.setTargetAtTime(1.0 + norm * 4.5, t, 0.02);
      this.djFilterHP.frequency.setTargetAtTime(20, t, 0.02);
    } else if (val > 0.02) {
      const norm = val;
      const hpFreq = 20 * Math.pow(4500 / 20, norm);
      this.djFilterHP.frequency.setTargetAtTime(hpFreq, t, 0.02);
      this.djFilterHP.Q.setTargetAtTime(1.0 + norm * 3.5, t, 0.02);
      this.djFilterLP.frequency.setTargetAtTime(20000, t, 0.02);
    } else {
      this.djFilterLP.frequency.setTargetAtTime(20000, t, 0.02);
      this.djFilterLP.Q.setTargetAtTime(0.7, t, 0.02);
      this.djFilterHP.frequency.setTargetAtTime(20, t, 0.02);
      this.djFilterHP.Q.setTargetAtTime(0.7, t, 0.02);
    }
  }

  getDJSweepCutoffInfo(val) {
    if (val < -0.02) {
      const norm = Math.abs(val);
      const freq = Math.round(20000 * Math.pow(250 / 20000, norm));
      return { type: 'LOWPASS', freq: `${freq} Hz` };
    } else if (val > 0.02) {
      const norm = val;
      const freq = Math.round(20 * Math.pow(4500 / 20, norm));
      return { type: 'HIGHPASS', freq: `${freq} Hz` };
    }
    return { type: 'BYPASS', freq: '20Hz - 20kHz' };
  }

  setDelaySend(level) {
    if (!this.delaySend) return;
    this.delaySend.gain.setTargetAtTime(level, this.ctx.currentTime, 0.02);
  }

  setDelayFeedback(level) {
    if (!this.delayFeedback) return;
    const fb = Math.max(0, Math.min(0.85, level));
    this.delayFeedback.gain.setTargetAtTime(fb, this.ctx.currentTime, 0.02);
  }

  setBPM(bpm) {
    if (!this.delayNode) return;
    const beatSec = 60 / bpm;
    const syncTime = beatSec * 0.75;
    this.delayNode.delayTime.setTargetAtTime(Math.min(1.1, syncTime), this.ctx.currentTime, 0.05);
  }

  getDelayTimeMs(bpm) {
    const beatSec = 60 / bpm;
    return Math.round(beatSec * 0.75 * 1000);
  }

  setScale(root, mode) {
    if (this.rootFreqs[root]) this.rootNote = root;
    if (this.scales[mode]) this.scaleMode = mode;
  }

  getNoteFreq(stepPitch, octaveShift = 0) {
    const baseFreq = this.rootFreqs[this.rootNote] || 36.71;
    const scaleIntervals = this.scales[this.scaleMode] || this.scales.minor;
    const interval = scaleIntervals[Math.abs(stepPitch) % scaleIntervals.length];
    const octaveMultiplier = Math.pow(2, octaveShift + Math.floor(Math.abs(stepPitch) / scaleIntervals.length));
    return baseFreq * Math.pow(2, interval / 12.0) * octaveMultiplier;
  }

  getNoteName(stepPitch, octave = 2) {
    const scaleIntervals = this.scales[this.scaleMode] || this.scales.minor;
    const semitones = scaleIntervals[Math.abs(stepPitch) % scaleIntervals.length];
    const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const rootIndex = notes.indexOf(this.rootNote);
    const noteName = notes[(rootIndex + semitones) % 12];
    const oct = octave + Math.floor(Math.abs(stepPitch) / scaleIntervals.length);
    return `${noteName}${oct}`;
  }

  canPlayTrack(trackIndex) {
    const states = this.trackStates;
    const hasSolo = states.some(s => s.solo);
    if (hasSolo) {
      return states[trackIndex].solo;
    }
    return !states[trackIndex].muted;
  }

  /* -------------------------------------------------------------------------
   * INTERACTIVE ANALYSER PING (Excites harmonic band on monitor hover click/drag)
   * ------------------------------------------------------------------------- */
  pingHarmonicFreq(freqHz, gainAmt = 0.15) {
    if (!this.ctx || !this.isUnlocked) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const f = Math.max(40, Math.min(12000, freqHz));

    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, t);

    g.gain.setValueAtTime(gainAmt, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);

    osc.connect(g);
    g.connect(this.djFilterLP);
    g.connect(this.delaySend);

    osc.start(t);
    osc.stop(t + 0.2);
  }

  /* -------------------------------------------------------------------------
   * PERFORMANCE FX: TAPE STOP & BEAT STUTTER ROLL
   * ------------------------------------------------------------------------- */
  triggerTapeStop(duration = 0.6) {
    if (!this.ctx || this.isTapeStopping) return;
    this.isTapeStopping = true;
    const t = this.ctx.currentTime;
    
    this.stutterGain.gain.setValueAtTime(1.0, t);
    this.stutterGain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    this.djFilterLP.frequency.setValueAtTime(this.djFilterLP.frequency.value, t);
    this.djFilterLP.frequency.exponentialRampToValueAtTime(100, t + duration);

    setTimeout(() => {
      if (!this.ctx) return;
      const tNow = this.ctx.currentTime;
      this.stutterGain.gain.setTargetAtTime(1.0, tNow, 0.03);
      this.djFilterLP.frequency.setTargetAtTime(20000, tNow, 0.05);
      this.isTapeStopping = false;
    }, duration * 1000 + 100);
  }

  startBeatStutter(rateHz = 16) {
    if (!this.ctx) return;
    this.stopBeatStutter();
    const periodMs = (1000 / rateHz);
    let state = true;
    this.stutterInterval = setInterval(() => {
      if (!this.ctx) return;
      state = !state;
      this.stutterGain.gain.setTargetAtTime(state ? 1.0 : 0.0, this.ctx.currentTime, 0.004);
    }, periodMs / 2);
  }

  stopBeatStutter() {
    if (this.stutterInterval) {
      clearInterval(this.stutterInterval);
      this.stutterInterval = null;
    }
    if (this.ctx && this.stutterGain) {
      this.stutterGain.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.01);
    }
  }

  triggerPad(trackIndex, time = null, stepPitch = null, velocity = 1.0) {
    if (!this.ctx) this.init();
    if (!this.isUnlocked) {
      this.unlock();
    }
    if (!this.canPlayTrack(trackIndex)) return;

    const playTime = time !== null ? time : this.ctx.currentTime;
    const trackVolume = this.trackStates[trackIndex].volume * velocity;

    switch (trackIndex) {
      case 0: this.playKick(playTime, trackVolume); break;
      case 1: this.playSnare(playTime, trackVolume); break;
      case 2: this.playClosedHat(playTime, trackVolume); break;
      case 3: this.playOpenHat(playTime, trackVolume); break;
      case 4: this.playBass(playTime, trackVolume, stepPitch); break;
      case 5: this.playChord(playTime, trackVolume, stepPitch); break;
      case 6: this.playPluck(playTime, trackVolume, stepPitch); break;
      case 7: this.playFX(playTime, trackVolume); break;
    }
  }

  playKick(t, volume = 1.0) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(84, t + 0.035);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.28);

    gain.gain.setValueAtTime(1.15 * volume, t);
    gain.gain.exponentialRampToValueAtTime(0.7, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);

    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(480, t);
    clickGain.gain.setValueAtTime(0.45 * volume, t);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);

    clickOsc.connect(clickGain);
    clickGain.connect(this.djFilterLP);

    osc.connect(gain);
    gain.connect(this.djFilterLP);

    osc.start(t);
    clickOsc.start(t);
    osc.stop(t + 0.4);
    clickOsc.stop(t + 0.02);
  }

  playSnare(t, volume = 1.0) {
    if (this.whiteNoiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.whiteNoiseBuffer;

      const noiseFilter = this.ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(1850, t);
      noiseFilter.Q.setValueAtTime(1.5, t);

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.35 * volume, t);
      noiseGain.gain.setValueAtTime(0.95 * volume, t + 0.014);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(this.djFilterLP);
      noiseGain.connect(this.delaySend);

      noise.start(t);
      noise.stop(t + 0.24);
    }

    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.09);

    oscGain.gain.setValueAtTime(0.65 * volume, t);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

    osc.connect(oscGain);
    oscGain.connect(this.djFilterLP);

    osc.start(t);
    osc.stop(t + 0.13);
  }

  playClosedHat(t, volume = 1.0) {
    if (!this.whiteNoiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.whiteNoiseBuffer;

    const hpFilter = this.ctx.createBiquadFilter();
    hpFilter.type = 'highpass';
    hpFilter.frequency.setValueAtTime(7800, t);

    const bpFilter = this.ctx.createBiquadFilter();
    bpFilter.type = 'bandpass';
    bpFilter.frequency.setValueAtTime(10500, t);
    bpFilter.Q.setValueAtTime(4.2, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.75 * volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);

    noise.connect(hpFilter);
    hpFilter.connect(bpFilter);
    bpFilter.connect(gain);
    gain.connect(this.djFilterLP);

    noise.start(t);
    noise.stop(t + 0.05);
  }

  playOpenHat(t, volume = 1.0) {
    if (!this.whiteNoiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.whiteNoiseBuffer;

    const chime1 = this.ctx.createOscillator();
    const chime2 = this.ctx.createOscillator();
    const chimeGain = this.ctx.createGain();
    chime1.type = 'square';
    chime2.type = 'square';
    chime1.frequency.setValueAtTime(3900, t);
    chime2.frequency.setValueAtTime(5750, t);
    chimeGain.gain.setValueAtTime(0.09 * volume, t);
    chimeGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);

    chime1.connect(chimeGain);
    chime2.connect(chimeGain);

    const hpFilter = this.ctx.createBiquadFilter();
    hpFilter.type = 'highpass';
    hpFilter.frequency.setValueAtTime(6800, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.6 * volume, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);

    noise.connect(hpFilter);
    hpFilter.connect(gain);
    chimeGain.connect(gain);

    gain.connect(this.djFilterLP);
    gain.connect(this.delaySend);

    noise.start(t);
    chime1.start(t);
    chime2.start(t);

    noise.stop(t + 0.4);
    chime1.stop(t + 0.4);
    chime2.stop(t + 0.4);
  }

  playBass(t, volume = 1.0, pitchStep = null) {
    const p = (pitchStep !== null) ? pitchStep : 0;
    const freq = this.getNoteFreq(p, 1);

    const sawOsc = this.ctx.createOscillator();
    const subOsc = this.ctx.createOscillator();
    sawOsc.type = 'sawtooth';
    subOsc.type = 'triangle';

    sawOsc.frequency.setValueAtTime(freq, t);
    subOsc.frequency.setValueAtTime(freq / 2, t);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(6.5, t);
    filter.frequency.setValueAtTime(240, t);
    filter.frequency.exponentialRampToValueAtTime(1900, t + 0.035);
    filter.frequency.exponentialRampToValueAtTime(320, t + 0.22);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.8 * volume, t);
    gain.gain.exponentialRampToValueAtTime(0.5, t + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);

    sawOsc.connect(filter);
    subOsc.connect(filter);
    filter.connect(gain);
    gain.connect(this.djFilterLP);

    sawOsc.start(t);
    subOsc.start(t);
    sawOsc.stop(t + 0.3);
    subOsc.stop(t + 0.3);
  }

  playChord(t, volume = 1.0, pitchStep = null) {
    const p = (pitchStep !== null) ? pitchStep : 0;
    const rootF = this.getNoteFreq(p, 2);
    const thirdF = this.getNoteFreq(p + 2, 2);
    const fifthF = this.getNoteFreq(p + 4, 2);
    const seventhF = this.getNoteFreq(p + 6, 2);
    const chordFreqs = [rootF, thirdF, fifthF, seventhF];

    const chordMaster = this.ctx.createGain();
    chordMaster.gain.setValueAtTime(0.48 * volume, t);
    chordMaster.gain.exponentialRampToValueAtTime(0.24, t + 0.15);
    chordMaster.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);

    const chordFilter = this.ctx.createBiquadFilter();
    chordFilter.type = 'lowpass';
    chordFilter.frequency.setValueAtTime(800, t);
    chordFilter.frequency.exponentialRampToValueAtTime(2700, t + 0.04);
    chordFilter.frequency.exponentialRampToValueAtTime(1050, t + 0.35);
    chordFilter.Q.setValueAtTime(2.6, t);

    chordFreqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.detune.setValueAtTime((idx - 1.5) * 7.5, t);

      osc.connect(chordFilter);
      osc.start(t);
      osc.stop(t + 0.45);
    });

    chordFilter.connect(chordMaster);
    chordMaster.connect(this.djFilterLP);
    chordMaster.connect(this.delaySend);
  }

  playPluck(t, volume = 1.0, pitchStep = null) {
    const p = (pitchStep !== null) ? pitchStep : 0;
    const freq = this.getNoteFreq(p, 3);

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'triangle';

    osc1.frequency.setValueAtTime(freq, t);
    osc2.frequency.setValueAtTime(freq * 2, t);
    osc2.detune.setValueAtTime(9, t);

    const pluckFilter = this.ctx.createBiquadFilter();
    pluckFilter.type = 'bandpass';
    pluckFilter.frequency.setValueAtTime(freq * 1.6, t);
    pluckFilter.Q.setValueAtTime(3.2, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.65 * volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

    osc1.connect(gain);
    osc2.connect(pluckFilter);
    pluckFilter.connect(gain);

    gain.connect(this.djFilterLP);
    gain.connect(this.delaySend);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.25);
    osc2.stop(t + 0.25);
  }

  playFX(t, volume = 1.0) {
    if (!this.pinkishNoiseBuffer) return;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.pinkishNoiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(7.5, t);
    filter.frequency.setValueAtTime(320, t);
    filter.frequency.exponentialRampToValueAtTime(4500, t + 0.55);
    filter.frequency.exponentialRampToValueAtTime(700, t + 1.1);

    const riserOsc = this.ctx.createOscillator();
    riserOsc.type = 'sawtooth';
    const baseRiser = (this.rootFreqs[this.rootNote] || 36.71) * 2;
    riserOsc.frequency.setValueAtTime(baseRiser, t);
    riserOsc.frequency.exponentialRampToValueAtTime(baseRiser * 8, t + 0.6);

    const riserGain = this.ctx.createGain();
    riserGain.gain.setValueAtTime(0.2 * volume, t);
    riserGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);

    riserOsc.connect(filter);
    riserOsc.start(t);
    riserOsc.stop(t + 0.85);

    const fxGain = this.ctx.createGain();
    fxGain.gain.setValueAtTime(0.05 * volume, t);
    fxGain.gain.linearRampToValueAtTime(0.75 * volume, t + 0.45);
    fxGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);

    noise.connect(filter);
    filter.connect(fxGain);
    fxGain.connect(this.djFilterLP);
    fxGain.connect(this.delaySend);

    noise.start(t);
    noise.stop(t + 1.25);
  }
}

window.SoundEngine = SoundEngine;
