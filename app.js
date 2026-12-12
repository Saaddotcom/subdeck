/**
 * SUBDECK Live Loop Station & Hardware Groovebox - Main Application Controller
 * Features:
 * - Lookahead micro-timed Web Audio sequencer engine with swing/shuffle
 * - 8 dynamic synthesis & drum tracks with per-step accents and drag-painting
 * - Interactive hardware rack proximity glow (--mx, --my) & live telemetry ticker
 * - 3D tactile perspective tilt on Performance Pads + Hover Audition glide rolls
 * - Interactive 512-point FFT visualizer crosshair probe & harmonic frequency ping
 * - Tactile range sliders with magnetic center detents & live numeric callout badges
 * - Built-in 16-bit stereo PCM WAV Master Audio Recorder
 * - Zero external dependencies, 100% portable
 */

document.addEventListener('DOMContentLoaded', () => {
  const engine = new SoundEngine();

  // App State
  const state = {
    isPlaying: false,
    bpm: 124,
    swing: 50, // 50% = straight, up to 75% = heavy triplet shuffle
    currentStep: 0,
    totalSteps: 16,
    activeBank: 0, // 0: A, 1: B, 2: C, 3: D
    activePreset: 'house',
    currentTheme: 'riso',
    rootNote: 'D',
    scaleMode: 'minor',
    hoverAudition: false,
    asciiMode: false,
    asciiTint: 'green',
    isRecording: false,
    recStartTime: 0,
    recTimer: null,
    // 4 Banks x 8 tracks x 16 steps matrix.
    // Each cell: 0 (inactive), 1 (active normal velocity 1.0), 2 (accented velocity 1.35)
    banks: Array(4).fill(null).map(() => 
      Array(8).fill(null).map(() => Array(16).fill(0))
    ),
    padHitCounts: Array(8).fill(0),
    padLastHoverTrigger: Array(8).fill(0),
    tapHistory: []
  };

  // Pre-configured Presets (loaded into Bank A)
  const PRESETS = {
    house: {
      name: 'House Groove',
      bpm: 124,
      swing: 54,
      root: 'D',
      scale: 'minor',
      grid: [
        [2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0], // Four-on-the-floor kick with accents
        [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0], // Snare on 2 & 4
        [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0], // Off-beat closed hat
        [0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0], // Open hat shimmer
        [2, 0, 0, 1, 0, 0, 1, 0, 0, 2, 0, 0, 1, 0, 0, 0], // Rolling bassline
        [0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 2, 0, 0], // Chord stab syncopation
        [0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 1, 0, 0, 0, 1, 0], // Pluck melody
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]  // Turnaround swell
      ]
    },
    breakbeat: {
      name: 'Breakbeat Jam',
      bpm: 130,
      swing: 58,
      root: 'F',
      scale: 'minor',
      grid: [
        [2, 0, 0, 0, 0, 0, 2, 0, 0, 1, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 1, 0],
        [1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1],
        [0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 2, 0],
        [2, 0, 0, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 2, 0, 0],
        [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0],
        [0, 0, 2, 0, 0, 0, 0, 0, 1, 0, 0, 2, 0, 0, 0, 0],
        [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
      ]
    },
    dub: {
      name: 'Midnight Dub',
      bpm: 112,
      swing: 62,
      root: 'A',
      scale: 'dorian',
      grid: [
        [2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 1, 0],
        [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0],
        [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0],
        [2, 0, 0, 1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0]
      ]
    },
    minimal: {
      name: 'Minimal Pulse',
      bpm: 122,
      swing: 50,
      root: 'C',
      scale: 'hirajoshi',
      grid: [
        [2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0],
        [0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 0, 2],
        [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 2, 0],
        [0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 1, 0],
        [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
      ]
    }
  };

  // DOM Elements
  const playBtn = document.getElementById('playBtn');
  const stopBtn = document.getElementById('stopBtn');
  const bpmSlider = document.getElementById('bpmSlider');
  const bpmDisplay = document.getElementById('bpmDisplay');
  const tapBtn = document.getElementById('tapBtn');
  const swingSlider = document.getElementById('swingSlider');
  const swingVal = document.getElementById('swingVal');
  const rootSelect = document.getElementById('rootSelect');
  const scaleSelect = document.getElementById('scaleSelect');
  const stepLengthSelect = document.getElementById('stepLengthSelect');
  const masterVolSlider = document.getElementById('masterVol');
  const masterVolVal = document.getElementById('masterVolVal');
  const djSweepSlider = document.getElementById('djSweep');
  const djSweepVal = document.getElementById('djSweepVal');
  const delaySendSlider = document.getElementById('delaySend');
  const delaySendVal = document.getElementById('delaySendVal');
  const randomizeBtn = document.getElementById('randomizeBtn');
  const clearBtn = document.getElementById('clearBtn');
  const shareBtn = document.getElementById('shareBtn');
  const audioBadge = document.getElementById('audioBadge');
  const audioStatusText = document.getElementById('audioStatusText');
  const unlockBanner = document.getElementById('unlockBanner');
  const visualizerCanvas = document.getElementById('visualizerCanvas');
  const visualizerWrapper = document.getElementById('visualizerWrapper');
  const canvasCrosshairX = document.getElementById('canvasCrosshairX');
  const canvasCrosshairY = document.getElementById('canvasCrosshairY');
  const canvasHoverBadge = document.getElementById('canvasHoverBadge');
  const performancePadsContainer = document.getElementById('performancePads');
  const tracksContainer = document.getElementById('tracksContainer');
  const stepsTimeline = document.getElementById('stepsTimeline');
  const telemetryReadout = document.getElementById('telemetryReadout');
  const recWavBtn = document.getElementById('recWavBtn');
  const hoverAuditionBtn = document.getElementById('hoverAuditionBtn');
  const crtToggleBtn = document.getElementById('crtToggleBtn');
  const asciiToggleBtn = document.getElementById('asciiToggleBtn');
  const asciiTintBtn = document.getElementById('asciiTintBtn');

  // Slider Callout Badges
  const calloutMasterVol = document.getElementById('calloutMasterVol');
  const calloutBpm = document.getElementById('calloutBpm');
  const calloutSwing = document.getElementById('calloutSwing');
  const calloutDJSweep = document.getElementById('calloutDJSweep');
  const calloutDelaySend = document.getElementById('calloutDelaySend');

  // Hype FX Buttons
  const roll8Btn = document.getElementById('roll8Btn');
  const roll16Btn = document.getElementById('roll16Btn');
  const roll32Btn = document.getElementById('roll32Btn');
  const tapeStopBtn = document.getElementById('tapeStopBtn');

  // Drag-to-paint state
  let isPointerDown = false;
  let paintValue = 1;

  // Visualizer interactive state
  let isVisualizerInteracting = false;

  // Look-ahead Web Audio Sequencer Clock with Swing
  let nextStepTime = 0.0;
  const lookahead = 25.0; // milliseconds
  const scheduleAheadTime = 0.1; // seconds
  let timerWorkerId = null;

  /* -------------------------------------------------------------------------
   * LIVE TELEMETRY MANAGER
   * ------------------------------------------------------------------------- */
  function setTelemetry(text) {
    if (telemetryReadout) {
      telemetryReadout.textContent = text;
    }
  }

  function resetTelemetry() {
    if (state.isRecording) {
      setTelemetry('MASTER RECORDER ACTIVE // CAPTURING 16-BIT STEREO PCM...');
    } else {
      setTelemetry('READY // SUBDECK HARDWARE GROOVEBOX');
    }
  }

  /* -------------------------------------------------------------------------
   * SLIDER CALLOUT POSITIONING
   * ------------------------------------------------------------------------- */
  function updateSliderCallout(slider, callout, text) {
    if (!slider || !callout) return;
    callout.textContent = text;
    const min = parseFloat(slider.min) || 0;
    const max = parseFloat(slider.max) || 100;
    const val = parseFloat(slider.value);
    const ratio = Math.max(0, Math.min(1, (val - min) / (max - min)));
    const percent = ratio * 100;
    callout.style.left = `calc(${percent}% + ${(0.5 - ratio) * 14}px)`;
  }

  /* -------------------------------------------------------------------------
   * SEQUENCER CLOCK & AUDIO TIMING
   * ------------------------------------------------------------------------- */
  function getStepDuration(stepIndex) {
    const baseDuration = (60.0 / state.bpm) * 0.25; // standard 16th
    const swingFactor = (state.swing - 50) / 100.0;
    if (stepIndex % 2 === 0) {
      return baseDuration * (1 + swingFactor);
    } else {
      return baseDuration * (1 - swingFactor);
    }
  }

  function nextNote() {
    const dur = getStepDuration(state.currentStep);
    nextStepTime += dur;
    state.currentStep = (state.currentStep + 1) % state.totalSteps;
  }

  function scheduleNote(stepNumber, time) {
    const activeGrid = state.banks[state.activeBank];
    for (let trackIdx = 0; trackIdx < 8; trackIdx++) {
      const cellVal = activeGrid[trackIdx][stepNumber];
      if (cellVal > 0) {
        const velocity = (cellVal === 2) ? 1.35 : 1.0;
        const stepPitch = stepNumber % 8;
        engine.triggerPad(trackIdx, time, stepPitch, velocity);
      }
    }

    const drawDelay = Math.max(0, (time - engine.ctx.currentTime) * 1000);
    setTimeout(() => {
      updatePlayheadUI(stepNumber);
    }, drawDelay);
  }

  function scheduler() {
    if (!state.isPlaying || !engine.ctx) return;
    while (nextStepTime < engine.ctx.currentTime + scheduleAheadTime) {
      scheduleNote(state.currentStep, nextStepTime);
      nextNote();
    }
  }

  /* -------------------------------------------------------------------------
   * AUDIO UNLOCK & PLAYBACK CONTROL
   * ------------------------------------------------------------------------- */
  async function ensureAudioUnlocked() {
    const ok = await engine.unlock();
    if (ok) {
      audioBadge.classList.add('unlocked');
      audioStatusText.textContent = 'ENGINE ACTIVE';
      unlockBanner.classList.add('hidden');
    }
    return ok;
  }

  async function startPlayback() {
    await ensureAudioUnlocked();
    if (state.isPlaying) return;

    state.isPlaying = true;
    state.currentStep = 0;
    nextStepTime = engine.ctx.currentTime + 0.05;
    
    playBtn.classList.add('playing');
    playBtn.innerHTML = '❚❚ PAUSE';

    timerWorkerId = setInterval(scheduler, lookahead);
    setTelemetry(`PLAYING // ${state.bpm} BPM | BANK ${String.fromCharCode(65 + state.activeBank)} | SWING ${state.swing}%`);
  }

  function stopPlayback() {
    state.isPlaying = false;
    if (timerWorkerId) {
      clearInterval(timerWorkerId);
      timerWorkerId = null;
    }
    playBtn.classList.remove('playing');
    playBtn.innerHTML = '▶ PLAY';
    clearPlayheadUI();
    resetTelemetry();
  }

  function togglePlayback() {
    if (state.isPlaying) stopPlayback();
    else startPlayback();
  }

  /* -------------------------------------------------------------------------
   * SEQUENCER RENDERING & INTERACTIVITY
   * ------------------------------------------------------------------------- */
  function renderSequencer() {
    // 1. Timeline Header
    stepsTimeline.innerHTML = '<div class="timeline-step">STEP / TRACK</div>';
    for (let s = 0; s < 16; s++) {
      const stepNum = s + 1;
      const isBeat = (s % 4 === 0);
      const isBeyondLength = s >= state.totalSteps;
      const div = document.createElement('div');
      div.className = `timeline-step ${isBeat ? 'beat' : ''} ${isBeyondLength ? 'disabled-step' : ''}`;
      div.textContent = stepNum.toString().padStart(2, '0');
      stepsTimeline.appendChild(div);
    }

    // 2. Render Performance Pads with 3D Tilt, Specular Coordinates & Hover Audition
    performancePadsContainer.innerHTML = '';
    engine.tracks.forEach((track, idx) => {
      const pad = document.createElement('div');
      pad.className = 'live-pad';
      pad.id = `perf-pad-${idx}`;
      pad.innerHTML = `
        <span class="pad-keycap">${track.key} / ${track.altKey}</span>
        <span class="pad-name">${track.name}</span>
        <span class="pad-hits" id="pad-hits-${idx}">HITS: ${state.padHitCounts[idx]}</span>
      `;

      // Tactile 3D Perspective Tilt on Pointer Move
      pad.addEventListener('pointermove', (e) => {
        const rect = pad.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;

        // Smooth clamped tilt: noticeable 6 deg
        const tiltX = (((y - centerY) / centerY) * -6.0).toFixed(2);
        const tiltY = (((x - centerX) / centerX) * 6.0).toFixed(2);

        pad.style.setProperty('--tiltX', `${tiltX}deg`);
        pad.style.setProperty('--tiltY', `${tiltY}deg`);
        pad.style.setProperty('--pad-mx', `${x}px`);
        pad.style.setProperty('--pad-my', `${y}px`);

        // Telemetry Update
        const noteName = engine.getNoteName(0, idx < 4 ? 1 : 2);
        setTelemetry(`PAD ${idx + 1} // ${track.name.toUpperCase()} [${track.desc.toUpperCase()}] | PITCH: ${noteName} | TRIGGERS: ${state.padHitCounts[idx]}`);

        // Hover Audition Glide Trigger
        if (state.hoverAudition) {
          const now = performance.now();
          if (now - state.padLastHoverTrigger[idx] > 85) {
            state.padLastHoverTrigger[idx] = now;
            const speed = Math.hypot(e.movementX || 0, e.movementY || 0);
            const velocity = Math.min(1.4, Math.max(0.65, 0.75 + speed * 0.04));
            ensureAudioUnlocked();
            triggerPadWithFeedback(idx, velocity);
          }
        }
      });

      pad.addEventListener('pointerenter', (e) => {
        if (state.hoverAudition) {
          const now = performance.now();
          if (now - state.padLastHoverTrigger[idx] > 85) {
            state.padLastHoverTrigger[idx] = now;
            ensureAudioUnlocked();
            triggerPadWithFeedback(idx, 1.05);
          }
        }
      });

      pad.addEventListener('pointerleave', () => {
        pad.style.setProperty('--tiltX', '0deg');
        pad.style.setProperty('--tiltY', '0deg');
        resetTelemetry();
      });

      pad.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        ensureAudioUnlocked();
        triggerPadWithFeedback(idx, 1.25);
      });

      performancePadsContainer.appendChild(pad);
    });

    // 3. Render 8 Track Rows with Mute, Solo, and 16 Steps
    // NOTE: #patternMatrix and .step-cell strictly have transform: none to guarantee 100% click/drag precision
    tracksContainer.innerHTML = '';
    const activeGrid = state.banks[state.activeBank];

    engine.tracks.forEach((track, trackIdx) => {
      const row = document.createElement('div');
      row.className = 'track-row';
      row.dataset.track = trackIdx;

      // Track header strip
      const strip = document.createElement('div');
      strip.className = 'track-info-strip';
      strip.innerHTML = `
        <div class="track-name-group" title="Preview track voice (${track.desc})">
          <div class="track-color-indicator" style="background: ${track.color};"></div>
          <span class="track-name-text">${track.name}</span>
        </div>
        <div class="track-meta">
          <button class="btn-track-action mute-btn ${engine.trackStates[trackIdx].muted ? 'active-mute' : ''}" title="Mute track (M)">M</button>
          <button class="btn-track-action solo-btn ${engine.trackStates[trackIdx].solo ? 'active-solo' : ''}" title="Solo track (S)">S</button>
        </div>
      `;

      strip.querySelector('.track-name-group').addEventListener('click', () => {
        ensureAudioUnlocked();
        triggerPadWithFeedback(trackIdx, 1.15);
      });

      const muteBtn = strip.querySelector('.mute-btn');
      muteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        engine.trackStates[trackIdx].muted = !engine.trackStates[trackIdx].muted;
        muteBtn.classList.toggle('active-mute', engine.trackStates[trackIdx].muted);
        setTelemetry(`TRACK ${trackIdx + 1} (${track.name}) MUTE: ${engine.trackStates[trackIdx].muted ? 'ON' : 'OFF'}`);
      });

      const soloBtn = strip.querySelector('.solo-btn');
      soloBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        engine.trackStates[trackIdx].solo = !engine.trackStates[trackIdx].solo;
        soloBtn.classList.toggle('active-solo', engine.trackStates[trackIdx].solo);
        setTelemetry(`TRACK ${trackIdx + 1} (${track.name}) SOLO: ${engine.trackStates[trackIdx].solo ? 'ON' : 'OFF'}`);
      });

      row.appendChild(strip);

      // 16 Step cells
      for (let s = 0; s < 16; s++) {
        const cell = document.createElement('div');
        const isBeyondLength = s >= state.totalSteps;
        cell.className = `step-cell ${s % 4 === 0 ? 'beat-start' : ''} ${isBeyondLength ? 'disabled-step' : ''}`;
        cell.dataset.track = trackIdx;
        cell.dataset.step = s;

        const cellVal = activeGrid[trackIdx][s];
        if (cellVal > 0) {
          cell.classList.add('active');
          if (cellVal === 2) cell.classList.add('accented');
        }

        cell.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          ensureAudioUnlocked();
          isPointerDown = true;

          // Alt+Click or Right-Click toggles Accent mode
          if (e.altKey || e.button === 2) {
            toggleStepAccent(trackIdx, s);
            return;
          }

          // Normal toggle: 0 -> 1 -> 0
          const current = activeGrid[trackIdx][s];
          paintValue = current > 0 ? 0 : 1;
          setStepValue(trackIdx, s, paintValue);
        });

        cell.addEventListener('pointerenter', () => {
          if (isPointerDown) {
            setStepValue(trackIdx, s, paintValue);
          }
        });

        cell.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          toggleStepAccent(trackIdx, s);
        });

        row.appendChild(cell);
      }

      tracksContainer.appendChild(row);
    });

    window.addEventListener('pointerup', () => {
      isPointerDown = false;
    });
  }

  function setStepValue(trackIdx, stepIdx, val) {
    if (stepIdx >= state.totalSteps) return;
    const activeGrid = state.banks[state.activeBank];
    activeGrid[trackIdx][stepIdx] = val;

    const cell = document.querySelector(`.step-cell[data-track="${trackIdx}"][data-step="${stepIdx}"]`);
    if (cell) {
      cell.classList.toggle('active', val > 0);
      cell.classList.toggle('accented', val === 2);
    }

    if (val > 0 && !state.isPlaying) {
      engine.triggerPad(trackIdx, null, stepIdx % 8, val === 2 ? 1.35 : 1.0);
    }
  }

  function toggleStepAccent(trackIdx, stepIdx) {
    if (stepIdx >= state.totalSteps) return;
    const activeGrid = state.banks[state.activeBank];
    const current = activeGrid[trackIdx][stepIdx];
    const next = (current === 2) ? 0 : 2;
    setStepValue(trackIdx, stepIdx, next);
  }

  function triggerPadWithFeedback(trackIdx, velocity = 1.0) {
    engine.triggerPad(trackIdx, null, null, velocity);
    
    state.padHitCounts[trackIdx]++;
    const hitLabel = document.getElementById(`pad-hits-${trackIdx}`);
    if (hitLabel) hitLabel.textContent = `HITS: ${state.padHitCounts[trackIdx]}`;

    const pad = document.getElementById(`perf-pad-${trackIdx}`);
    if (pad) {
      pad.classList.add('hit');
      setTimeout(() => pad.classList.remove('hit'), 120);
    }

    const row = document.querySelector(`.track-row[data-track="${trackIdx}"] .track-info-strip`);
    if (row) {
      row.style.borderColor = 'var(--c-signal)';
      setTimeout(() => { row.style.borderColor = ''; }, 120);
    }
  }

  function updatePlayheadUI(stepIdx) {
    const prevCells = document.querySelectorAll('.step-cell.playhead');
    prevCells.forEach(c => c.classList.remove('playhead'));

    const currentColumn = document.querySelectorAll(`.step-cell[data-step="${stepIdx}"]`);
    currentColumn.forEach(c => c.classList.add('playhead'));
  }

  function clearPlayheadUI() {
    const playheadCells = document.querySelectorAll('.step-cell.playhead');
    playheadCells.forEach(c => c.classList.remove('playhead'));
  }

  /* -------------------------------------------------------------------------
   * BANK SWITCHING & PRESETS
   * ------------------------------------------------------------------------- */
  function switchBank(bankIndex) {
    state.activeBank = bankIndex;
    document.querySelectorAll('.btn-bank').forEach(b => {
      b.classList.toggle('active', parseInt(b.dataset.bank, 10) === bankIndex);
    });

    const activeGrid = state.banks[bankIndex];
    for (let t = 0; t < 8; t++) {
      for (let s = 0; s < 16; s++) {
        const cell = document.querySelector(`.step-cell[data-track="${t}"][data-step="${s}"]`);
        if (cell) {
          const val = activeGrid[t][s];
          cell.classList.toggle('active', val > 0);
          cell.classList.toggle('accented', val === 2);
        }
      }
    }
    setTelemetry(`BANK ${String.fromCharCode(65 + bankIndex)} LOADED // PATTERN READY`);
  }

  function loadPreset(presetKey) {
    const preset = PRESETS[presetKey];
    if (!preset) return;
    
    state.activePreset = presetKey;
    state.bpm = preset.bpm;
    bpmSlider.value = preset.bpm;
    bpmDisplay.textContent = preset.bpm;
    updateSliderCallout(bpmSlider, calloutBpm, `${preset.bpm} BPM`);
    engine.setBPM(preset.bpm);

    if (preset.swing) {
      state.swing = preset.swing;
      swingSlider.value = preset.swing;
      swingVal.textContent = `${preset.swing}%`;
      updateSliderCallout(swingSlider, calloutSwing, `${preset.swing}%`);
    }

    if (preset.root) {
      state.rootNote = preset.root;
      rootSelect.value = preset.root;
    }

    if (preset.scale) {
      state.scaleMode = preset.scale;
      scaleSelect.value = preset.scale;
    }

    engine.setScale(state.rootNote, state.scaleMode);

    for (let t = 0; t < 8; t++) {
      for (let s = 0; s < 16; s++) {
        state.banks[state.activeBank][t][s] = preset.grid[t][s];
      }
    }

    document.querySelectorAll('.preset-chip').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.preset === presetKey);
    });

    switchBank(state.activeBank);
    setTelemetry(`PRESET LOADED // "${preset.name.toUpperCase()}" [${preset.bpm} BPM]`);
  }

  function randomizeBeat() {
    document.querySelectorAll('.preset-chip').forEach(b => b.classList.remove('active'));
    const activeGrid = state.banks[state.activeBank];

    for (let s = 0; s < 16; s++) {
      activeGrid[0][s] = (s % 4 === 0) ? 2 : (Math.random() < 0.15 && s % 2 === 1 ? 1 : 0);
      activeGrid[1][s] = (s === 4 || s === 12) ? 2 : (Math.random() < 0.12 ? 1 : 0);
      activeGrid[2][s] = (s % 2 === 0) ? (Math.random() < 0.4 ? 2 : 1) : (Math.random() < 0.3 ? 1 : 0);
      activeGrid[3][s] = (s % 4 === 2) && (Math.random() < 0.6) ? 2 : 0;
      activeGrid[4][s] = Math.random() < 0.35 ? (Math.random() < 0.4 ? 2 : 1) : 0;
      activeGrid[5][s] = ((s % 4 === 0 && Math.random() < 0.5) || (Math.random() < 0.15)) ? 2 : 0;
      activeGrid[6][s] = Math.random() < 0.28 ? 1 : 0;
      activeGrid[7][s] = (s === 15 && Math.random() < 0.7) ? 2 : 0;
    }

    switchBank(state.activeBank);
    setTelemetry(`CROWD JAM RANDOMIZED // BANK ${String.fromCharCode(65 + state.activeBank)}`);
  }

  function clearActiveBank() {
    const activeGrid = state.banks[state.activeBank];
    for (let t = 0; t < 8; t++) {
      for (let s = 0; s < 16; s++) {
        activeGrid[t][s] = 0;
      }
    }
    switchBank(state.activeBank);
    setTelemetry(`CLEARED BANK ${String.fromCharCode(65 + state.activeBank)}`);
  }

  function handleTapTempo() {
    const now = performance.now();
    state.tapHistory.push(now);
    if (state.tapHistory.length > 5) state.tapHistory.shift();

    if (state.tapHistory.length >= 2) {
      let intervals = [];
      for (let i = 1; i < state.tapHistory.length; i++) {
        const diff = state.tapHistory[i] - state.tapHistory[i - 1];
        if (diff < 2500 && diff > 150) {
          intervals.push(diff);
        }
      }

      if (intervals.length > 0) {
        const avgMs = intervals.reduce((a, b) => a + b, 0) / intervals.length;
        const calculatedBpm = Math.round(60000 / avgMs);
        const clampedBpm = Math.max(70, Math.min(180, calculatedBpm));
        
        state.bpm = clampedBpm;
        bpmSlider.value = clampedBpm;
        bpmDisplay.textContent = clampedBpm;
        updateSliderCallout(bpmSlider, calloutBpm, `${clampedBpm} BPM`);
        engine.setBPM(clampedBpm);
        setTelemetry(`TAP TEMPO CALCULATED // ${clampedBpm} BPM`);
      }
    }
  }

  function showToast(msg) {
    const toast = document.createElement('div');
    toast.className = 'toast-notice';
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 250);
    }, 2000);
  }

  function exportPattern() {
    const exportData = {
      bpm: state.bpm,
      swing: state.swing,
      root: state.rootNote,
      scale: state.scaleMode,
      totalSteps: state.totalSteps,
      banks: state.banks
    };

    const jsonStr = JSON.stringify(exportData);
    const encoded = encodeURIComponent(btoa(jsonStr));
    const shareUrl = `${window.location.origin}${window.location.pathname}#pattern=${encoded}`;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareUrl).then(() => {
        showToast('✓ SHARE LINK COPIED TO CLIPBOARD!');
      }).catch(() => {
        prompt('Copy Pattern Link:', shareUrl);
      });
    } else {
      prompt('Copy Pattern Link:', shareUrl);
    }
    setTelemetry('PATTERN EXPORTED // SHARE LINK READY');
  }

  function checkImportFromHash() {
    try {
      if (window.location.hash.startsWith('#pattern=')) {
        const raw = window.location.hash.replace('#pattern=', '');
        const jsonStr = atob(decodeURIComponent(raw));
        const data = JSON.parse(jsonStr);
        if (data.banks && Array.isArray(data.banks)) {
          state.banks = data.banks;
          if (data.bpm) {
            state.bpm = data.bpm;
            bpmSlider.value = data.bpm;
            bpmDisplay.textContent = data.bpm;
            updateSliderCallout(bpmSlider, calloutBpm, `${data.bpm} BPM`);
            engine.setBPM(data.bpm);
          }
          if (data.swing) {
            state.swing = data.swing;
            swingSlider.value = data.swing;
            swingVal.textContent = `${data.swing}%`;
            updateSliderCallout(swingSlider, calloutSwing, `${data.swing}%`);
          }
          if (data.root) {
            state.rootNote = data.root;
            rootSelect.value = data.root;
          }
          if (data.scale) {
            state.scaleMode = data.scale;
            scaleSelect.value = data.scale;
          }
          if (data.totalSteps) {
            state.totalSteps = data.totalSteps;
            stepLengthSelect.value = data.totalSteps;
          }
          engine.setScale(state.rootNote, state.scaleMode);
          switchBank(0);
          showToast('✓ IMPORTED PATTERN FROM URL!');
          setTelemetry('IMPORTED CUSTOM PATTERN FROM URL HASH');
        }
      }
    } catch (e) {
      console.warn('Could not parse pattern hash', e);
    }
  }

  /* -------------------------------------------------------------------------
   * REAL-TIME VISUALIZER & INTERACTIVE HARMONIC PROBE
   * ------------------------------------------------------------------------- */
  function setupVisualizer() {
    const canvas = visualizerCanvas;
    const ctx = canvas.getContext('2d');
    
    function resizeCanvas() {
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * (window.devicePixelRatio || 1);
      canvas.height = rect.height * (window.devicePixelRatio || 1);
      ctx.scale(window.devicePixelRatio || 1, window.devicePixelRatio || 1);
    }
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const bufferLength = 256;
    const timeData = new Uint8Array(bufferLength);
    const freqData = new Uint8Array(bufferLength);

    function draw() {
      requestAnimationFrame(draw);
      const w = canvas.getBoundingClientRect().width;
      const h = canvas.getBoundingClientRect().height;

      ctx.clearRect(0, 0, w, h);

      // Hardware grid background ticks
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      if (!engine.analyser) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
        ctx.stroke();
        return;
      }

      engine.analyser.getByteFrequencyData(freqData);
      engine.analyser.getByteTimeDomainData(timeData);

      // AUDIO-REACTIVE ASCII / HOLOGRAPHIC SCOPE MODE
      if (state.asciiMode) {
        const isAmber = state.asciiTint === 'amber';
        const fgColor = isAmber ? '#FFB000' : '#33FF66';
        const brightColor = isAmber ? '#FFE57F' : '#99FFBB';
        const dimColor = isAmber ? 'rgba(255, 176, 0, 0.35)' : 'rgba(51, 255, 102, 0.35)';
        const glowColor = isAmber ? 'rgba(255, 176, 0, 0.12)' : 'rgba(51, 255, 102, 0.12)';

        ctx.fillStyle = '#050807';
        ctx.fillRect(0, 0, w, h);

        ctx.font = '9px monospace';
        ctx.textBaseline = 'top';

        // Internal HUD banner
        const totalEnergy = freqData.reduce((acc, v) => acc + v, 0);
        const energyPct = Math.min(99, Math.round((totalEnergy / (bufferLength * 255)) * 100 * 2.2));
        ctx.fillStyle = dimColor;
        ctx.fillText(`[ASCII_HOLO_SCOPE] FFT:512-PT  TRANSIENT:${energyPct}%  PHOSPHOR:${isAmber ? 'VT220_AMBER' : 'P1_GREEN'}`, 10, 8);

        // Density glyphs
        const GLYPHS = [' ', '·', ':', '=', '+', '*', '%', '#', '█'];
        const cols = 44;
        const colW = w / cols;
        const rows = 12;
        const startY = 22;
        const availableH = h - startY - 4;
        const rowH = availableH / rows;

        for (let c = 0; c < cols; c++) {
          const binIdx = Math.floor((c / cols) * 64);
          const fVal = freqData[binIdx] / 255.0;
          const activeRows = Math.floor(fVal * rows);
          const x = c * colW + 2;

          for (let r = 0; r < rows; r++) {
            const rowFromBottom = rows - 1 - r;
            const y = startY + r * rowH;

            if (rowFromBottom <= activeRows && activeRows > 0) {
              const glyphIndex = Math.min(GLYPHS.length - 1, Math.floor((rowFromBottom / rows) * GLYPHS.length));
              const glyph = GLYPHS[glyphIndex];

              if (rowFromBottom === activeRows && fVal > 0.08) {
                ctx.fillStyle = brightColor;
                ctx.fillText('▲', x, y);
              } else {
                ctx.fillStyle = (rowFromBottom > rows * 0.65) ? brightColor : fgColor;
                ctx.fillText(glyph, x, y);
              }
            } else if (Math.random() < 0.02) {
              ctx.fillStyle = glowColor;
              ctx.fillText('·', x, y);
            }
          }

          // Oscilloscope wave overlay glyphs
          const tVal = (timeData[c * 2] || 128) / 128.0;
          const waveY = (h / 2) + (tVal - 1.0) * (h * 0.36);
          ctx.fillStyle = brightColor;
          ctx.fillText('⚡', c * colW, waveY - 4);
        }
        return;
      }

      // Spectrum Bars
      const barCount = 32;
      const barWidth = (w / barCount) - 1;
      const computedSignal = getComputedStyle(document.documentElement).getPropertyValue('--c-signal').trim() || '#00E0B8';
      const computedAccent = getComputedStyle(document.documentElement).getPropertyValue('--c-accent').trim() || '#FF5C39';

      for (let i = 0; i < barCount; i++) {
        const val = freqData[i * 2] / 255.0;
        const barHeight = val * (h * 0.85);
        ctx.fillStyle = (i % 4 === 0) ? computedAccent : computedSignal;
        ctx.globalAlpha = 0.22;
        ctx.fillRect(i * (barWidth + 1), h - barHeight, barWidth, barHeight);
      }
      ctx.globalAlpha = 1.0;

      // Oscilloscope Waveform
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = computedSignal;
      ctx.beginPath();

      const sliceWidth = w / bufferLength;
      let x = 0;
      for (let i = 0; i < bufferLength; i++) {
        const v = timeData[i] / 128.0;
        const y = (v * h) / 2;

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
        x += sliceWidth;
      }
      ctx.stroke();
    }

    draw();

    // Visualizer Interactive Crosshair & Harmonic Ping Probe
    if (visualizerWrapper) {
      function handleVisualizerProbe(e) {
        const rect = visualizerWrapper.getBoundingClientRect();
        const clientX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
        const clientY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));

        // Position crosshairs
        if (canvasCrosshairX) {
          canvasCrosshairX.style.opacity = '1';
          canvasCrosshairX.style.left = `${clientX}px`;
        }
        if (canvasCrosshairY) {
          canvasCrosshairY.style.opacity = '1';
          canvasCrosshairY.style.top = `${clientY}px`;
        }

        // Calculate logarithmic frequency (20 Hz - 20,000 Hz)
        const normX = clientX / rect.width;
        const freqHz = Math.round(20 * Math.pow(20000 / 20, normX));

        // Calculate estimated dB from vertical position
        const normY = clientY / rect.height;
        const ampDb = (-(normY * 60)).toFixed(1);

        if (canvasHoverBadge) {
          canvasHoverBadge.style.opacity = '1';
          canvasHoverBadge.textContent = `${freqHz} Hz // ${ampDb} dB`;
          const badgeX = Math.min(rect.width - 120, Math.max(10, clientX + 12));
          const badgeY = Math.min(rect.height - 30, Math.max(10, clientY - 26));
          canvasHoverBadge.style.left = `${badgeX}px`;
          canvasHoverBadge.style.top = `${badgeY}px`;
        }

        setTelemetry(`SPECTRUM PROBE // ${freqHz} Hz [${ampDb} dB] | CLICK/DRAG TO AUDITION HARMONIC`);

        if (isVisualizerInteracting) {
          engine.pingHarmonicFreq(freqHz, 0.14);
        }
      }

      visualizerWrapper.addEventListener('pointermove', handleVisualizerProbe);

      visualizerWrapper.addEventListener('pointerdown', (e) => {
        ensureAudioUnlocked();
        isVisualizerInteracting = true;
        handleVisualizerProbe(e);
      });

      window.addEventListener('pointerup', () => {
        isVisualizerInteracting = false;
      });

      visualizerWrapper.addEventListener('pointerleave', () => {
        if (canvasCrosshairX) canvasCrosshairX.style.opacity = '0';
        if (canvasCrosshairY) canvasCrosshairY.style.opacity = '0';
        if (canvasHoverBadge) canvasHoverBadge.style.opacity = '0';
        resetTelemetry();
      });
    }

    // CRT Screen Tube Mode Toggle
    if (crtToggleBtn && visualizerWrapper) {
      crtToggleBtn.addEventListener('click', () => {
        const isNowCrt = visualizerWrapper.classList.toggle('crt-tube-active');
        crtToggleBtn.classList.toggle('active', isNowCrt);
        const label = crtToggleBtn.querySelector('span:last-child');
        if (label) {
          label.textContent = isNowCrt ? 'CRT: ON' : 'CRT: OFF';
        }
        setTelemetry(isNowCrt ? 'CRT GLASS TUBE ACTIVE // SCANLINES & PHOSPHOR BLOOM' : 'CRT MODE OFF // FLAT DIGITAL SCOPE');
      });
    }
  }

  /* -------------------------------------------------------------------------
   * KEYBOARD INTERACTION
   * ------------------------------------------------------------------------- */
  function setupKeyboard() {
    const keyMap = {
      '1': 0, 'q': 0, 'Q': 0,
      '2': 1, 'w': 1, 'W': 1,
      '3': 2, 'e': 2, 'E': 2,
      '4': 3, 'r': 3, 'R': 3,
      '5': 4, 'a': 4, 'A': 4,
      '6': 5, 's': 5, 'S': 5,
      '7': 6, 'd': 6, 'D': 6,
      '8': 7, 'f': 7, 'F': 7
    };

    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        ensureAudioUnlocked();
        togglePlayback();
        return;
      }

      if (e.shiftKey && ['A', 'B', 'C', 'D'].includes(e.key.toUpperCase())) {
        const bIdx = ['A', 'B', 'C', 'D'].indexOf(e.key.toUpperCase());
        switchBank(bIdx);
        return;
      }

      const key = e.key;
      if (key in keyMap) {
        e.preventDefault();
        ensureAudioUnlocked();
        const trackIdx = keyMap[key];
        triggerPadWithFeedback(trackIdx, 1.25);
      }
    });
  }

  /* -------------------------------------------------------------------------
   * HARDWARE PROXIMITY GLOW & EVENT SETUP
   * ------------------------------------------------------------------------- */
  function setupListeners() {
    // Hardware Rack Proximity Spotlight (--mx, --my)
    document.querySelectorAll('.interactive-rack').forEach(rack => {
      rack.addEventListener('pointermove', (e) => {
        const rect = rack.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        rack.style.setProperty('--mx', `${x}px`);
        rack.style.setProperty('--my', `${y}px`);
      });
    });

    // Audio Unlock Handlers
    audioBadge.addEventListener('click', ensureAudioUnlocked);
    unlockBanner.addEventListener('click', ensureAudioUnlocked);
    document.addEventListener('pointerdown', () => {
      if (!engine.isUnlocked) ensureAudioUnlocked();
    }, { once: true });

    // Transport buttons
    playBtn.addEventListener('click', togglePlayback);
    stopBtn.addEventListener('click', stopPlayback);

    // Range Sliders with Live Callouts & Detents
    bpmSlider.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      state.bpm = val;
      bpmDisplay.textContent = val;
      updateSliderCallout(bpmSlider, calloutBpm, `${val} BPM`);
      engine.setBPM(val);
      setTelemetry(`GROOVE CLOCK // ${val} BPM [${(60 / val * 1000).toFixed(1)}ms PER BEAT]`);
    });
    bpmSlider.parentElement.addEventListener('pointerenter', () => {
      setTelemetry(`GROOVE CLOCK // ${state.bpm} BPM [${(60 / state.bpm * 1000).toFixed(1)}ms PER BEAT]`);
    });
    bpmSlider.parentElement.addEventListener('pointerleave', resetTelemetry);

    swingSlider.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      state.swing = val;
      swingVal.textContent = `${val}%`;
      updateSliderCallout(swingSlider, calloutSwing, `${val}%`);
      const mode = val === 50 ? 'STRAIGHT 16THS' : (val < 60 ? 'LIGHT GROOVE' : 'TRIPLET SHUFFLE');
      setTelemetry(`SWING / SHUFFLE // ${val}% [${mode}]`);
    });
    swingSlider.parentElement.addEventListener('pointerenter', () => {
      setTelemetry(`SWING / SHUFFLE // ${state.swing}%`);
    });
    swingSlider.parentElement.addEventListener('pointerleave', resetTelemetry);

    rootSelect.addEventListener('change', (e) => {
      state.rootNote = e.target.value;
      engine.setScale(state.rootNote, state.scaleMode);
      setTelemetry(`SCALE ROOT KEY // ${state.rootNote} (${state.scaleMode.toUpperCase()})`);
    });

    scaleSelect.addEventListener('change', (e) => {
      state.scaleMode = e.target.value;
      engine.setScale(state.rootNote, state.scaleMode);
      setTelemetry(`SCALE MODE // ${state.rootNote} ${state.scaleMode.toUpperCase()}`);
    });

    stepLengthSelect.addEventListener('change', (e) => {
      state.totalSteps = parseInt(e.target.value, 10);
      renderSequencer();
      setTelemetry(`PATTERN LENGTH // ${state.totalSteps} STEPS`);
    });

    tapBtn.addEventListener('click', handleTapTempo);

    masterVolSlider.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      engine.setMasterVolume(val);
      const percent = Math.round(val * 100);
      if (masterVolVal) masterVolVal.textContent = `${percent}%`;
      updateSliderCallout(masterVolSlider, calloutMasterVol, `${percent}%`);
      setTelemetry(`MASTER GAIN // ${percent}% | 16-BIT STEREO BUS`);
    });
    masterVolSlider.parentElement.addEventListener('pointerenter', () => {
      setTelemetry(`MASTER GAIN // ${Math.round(masterVolSlider.value * 100)}%`);
    });
    masterVolSlider.parentElement.addEventListener('pointerleave', resetTelemetry);

    // DJ Filter Sweep with Magnetic Center Detent Snap
    djSweepSlider.addEventListener('input', (e) => {
      let val = parseFloat(e.target.value);
      if (Math.abs(val) < 0.04) {
        val = 0;
        djSweepSlider.value = 0;
      }
      engine.setDJSweep(val);
      const sweepInfo = engine.getDJSweepCutoffInfo(val);
      if (val < -0.02) {
        const text = `LP: ${sweepInfo.freq}`;
        djSweepVal.textContent = `LOWPASS (${Math.round(val * 100)}%)`;
        updateSliderCallout(djSweepSlider, calloutDJSweep, text);
        setTelemetry(`DJ FILTER // LOWPASS CUTOFF: ${sweepInfo.freq}`);
      } else if (val > 0.02) {
        const text = `HP: ${sweepInfo.freq}`;
        djSweepVal.textContent = `HIGHPASS (+${Math.round(val * 100)}%)`;
        updateSliderCallout(djSweepSlider, calloutDJSweep, text);
        setTelemetry(`DJ FILTER // HIGHPASS CUTOFF: ${sweepInfo.freq}`);
      } else {
        djSweepVal.textContent = 'BYPASS';
        updateSliderCallout(djSweepSlider, calloutDJSweep, 'BYPASS');
        setTelemetry('DJ FILTER // BYPASS (FULL SPECTRUM 20Hz-20kHz)');
      }
    });

    djSweepSlider.addEventListener('dblclick', () => {
      djSweepSlider.value = 0;
      engine.setDJSweep(0);
      djSweepVal.textContent = 'BYPASS';
      updateSliderCallout(djSweepSlider, calloutDJSweep, 'BYPASS');
      setTelemetry('DJ FILTER // RESET TO BYPASS');
    });

    djSweepSlider.parentElement.addEventListener('pointerenter', () => {
      const sweepInfo = engine.getDJSweepCutoffInfo(parseFloat(djSweepSlider.value));
      setTelemetry(`DJ FILTER // ${sweepInfo.type} ${sweepInfo.freq}`);
    });
    djSweepSlider.parentElement.addEventListener('pointerleave', resetTelemetry);

    // Delay Send Slider
    delaySendSlider.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      engine.setDelaySend(val);
      const percent = Math.round(val * 100);
      delaySendVal.textContent = `${percent}%`;
      updateSliderCallout(delaySendSlider, calloutDelaySend, `${percent}%`);
      const ms = engine.getDelayTimeMs(state.bpm);
      setTelemetry(`DUB DELAY SEND // ${percent}% | DOTTED-8TH SYNC: ${ms}ms`);
    });
    delaySendSlider.parentElement.addEventListener('pointerenter', () => {
      const ms = engine.getDelayTimeMs(state.bpm);
      setTelemetry(`DUB DELAY SEND // ${Math.round(delaySendSlider.value * 100)}% | ${ms}ms SYNC`);
    });
    delaySendSlider.parentElement.addEventListener('pointerleave', resetTelemetry);

    // Hover Audition Pill Button
    if (hoverAuditionBtn) {
      hoverAuditionBtn.addEventListener('click', () => {
        state.hoverAudition = !state.hoverAudition;
        hoverAuditionBtn.classList.toggle('active', state.hoverAudition);
        const label = hoverAuditionBtn.querySelector('span:last-child');
        if (label) {
          label.textContent = state.hoverAudition ? 'HOVER AUDITION: ON' : 'HOVER AUDITION: OFF';
        }
        if (state.hoverAudition) {
          ensureAudioUnlocked();
          setTelemetry('HOVER AUDITION ENABLED // GLIDE CURSOR ACROSS PADS TO AUDITION');
        } else {
          setTelemetry('HOVER AUDITION DISABLED');
        }
      });
    }

    // Master 16-bit PCM WAV Recorder Button
    if (recWavBtn) {
      recWavBtn.addEventListener('click', () => {
        if (!state.isRecording) {
          ensureAudioUnlocked();
          const started = engine.startRecording();
          if (!started) return;
          state.isRecording = true;
          state.recStartTime = Date.now();
          recWavBtn.classList.add('recording');
          recWavBtn.innerHTML = '■ STOP REC (00:00)';
          setTelemetry('MASTER RECORDER ACTIVE // CAPTURING 16-BIT STEREO PCM...');

          state.recTimer = setInterval(() => {
            const elapsed = Math.floor((Date.now() - state.recStartTime) / 1000);
            const m = String(Math.floor(elapsed / 60)).padStart(2, '0');
            const s = String(elapsed % 60).padStart(2, '0');
            recWavBtn.innerHTML = `■ STOP REC (${m}:${s})`;
          }, 500);
        } else {
          state.isRecording = false;
          clearInterval(state.recTimer);
          state.recTimer = null;
          recWavBtn.classList.remove('recording');
          recWavBtn.innerHTML = '● REC WAV';

          const wavBlob = engine.stopRecording();
          if (wavBlob && wavBlob.size > 44) {
            const url = URL.createObjectURL(wavBlob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `subdeck-master-${Date.now()}.wav`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 5000);
            showToast(`✓ DOWNLOADED ${(wavBlob.size / 1024).toFixed(1)} KB WAV!`);
            setTelemetry(`WAV EXPORT COMPLETE // ${(wavBlob.size / 1024).toFixed(1)} KB STEREO PCM DOWNLOADED`);
          } else {
            setTelemetry('RECORDER STOPPED // NO AUDIO CAPTURED');
          }
        }
      });
    }

    // Bank buttons
    document.querySelectorAll('.btn-bank').forEach(btn => {
      btn.addEventListener('click', () => {
        switchBank(parseInt(btn.dataset.bank, 10));
      });
    });

    // Hype Drop & Roll buttons
    function bindRollButton(btn, rateHz) {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        ensureAudioUnlocked();
        btn.classList.add('active');
        engine.startBeatStutter(rateHz);
        setTelemetry(`BEAT STUTTER ACTIVE // 1/${rateHz} NOTE ROLL`);
      });
      btn.addEventListener('pointerup', () => {
        btn.classList.remove('active');
        engine.stopBeatStutter();
        resetTelemetry();
      });
      btn.addEventListener('pointerleave', () => {
        btn.classList.remove('active');
        engine.stopBeatStutter();
        resetTelemetry();
      });
    }

    bindRollButton(roll8Btn, 8);
    bindRollButton(roll16Btn, 16);
    bindRollButton(roll32Btn, 32);

    tapeStopBtn.addEventListener('click', () => {
      ensureAudioUnlocked();
      engine.triggerTapeStop(0.65);
      setTelemetry('TAPE STOP TRIGGERED // 650ms DECELERATION');
    });

    randomizeBtn.addEventListener('click', randomizeBeat);
    clearBtn.addEventListener('click', clearActiveBank);
    shareBtn.addEventListener('click', exportPattern);

    // Presets
    document.querySelectorAll('.preset-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        loadPreset(btn.dataset.preset);
      });
    });

    // ASCII Holographic Scope Toggle
    if (asciiToggleBtn && visualizerWrapper) {
      asciiToggleBtn.addEventListener('click', () => {
        state.asciiMode = !state.asciiMode;
        visualizerWrapper.classList.toggle('ascii-mode-active', state.asciiMode);
        asciiToggleBtn.classList.toggle('active', state.asciiMode);
        const label = asciiToggleBtn.querySelector('span:last-child');
        if (label) {
          label.textContent = state.asciiMode ? 'ASCII: ON' : 'ASCII: OFF';
        }
        if (asciiTintBtn) {
          asciiTintBtn.style.display = state.asciiMode ? 'inline-flex' : 'none';
        }
        setTelemetry(state.asciiMode 
          ? `ASCII SCOPE ACTIVE // AUDIO-REACTIVE HOLOGRAPHIC GLYPHS (${state.asciiTint.toUpperCase()})` 
          : 'ASCII SCOPE OFF // ANALOGUE VECTOR TRACE');
      });

      asciiToggleBtn.addEventListener('mouseenter', () => {
        setTelemetry('TOGGLE AUDIO-REACTIVE ASCII HOLOGRAPHIC SCOPE MATRIX');
      });
      asciiToggleBtn.addEventListener('mouseleave', () => {
        resetTelemetry();
      });
    }

    // ASCII Tint Toggle (Green Phosphor vs Amber Gold)
    if (asciiTintBtn) {
      asciiTintBtn.addEventListener('click', () => {
        state.asciiTint = (state.asciiTint === 'green' ? 'amber' : 'green');
        const label = asciiTintBtn.querySelector('span:last-child') || asciiTintBtn;
        label.textContent = `TINT: ${state.asciiTint.toUpperCase()}`;
        setTelemetry(`ASCII PHOSPHOR TINT // ${state.asciiTint === 'green' ? 'P1 MATRIX GREEN (525nm)' : 'VT220 AMBER GOLD (600nm)'}`);
      });

      asciiTintBtn.addEventListener('mouseenter', () => {
        setTelemetry('CYCLE ASCII PHOSPHOR TINT: MATRIX GREEN / AMBER GOLD');
      });
      asciiTintBtn.addEventListener('mouseleave', () => {
        resetTelemetry();
      });
    }

    // Themes
    document.querySelectorAll('.theme-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const theme = btn.dataset.theme;
        state.currentTheme = theme;
        
        document.querySelectorAll('.theme-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        if (theme === 'riso') {
          document.documentElement.removeAttribute('data-theme');
        } else {
          document.documentElement.setAttribute('data-theme', theme);
        }

        const themeDescriptions = {
          riso: 'RISO NIGHT // DUAL-INK ANALOGUE CONSOLE',
          concrete: 'RAW CONCRETE & SIGNAL // INDUSTRIAL UTILITY',
          bunker: 'FOREST BUNKER // MIL-SPEC CRT PHOSPHOR',
          tokyo: 'TOKYO NIGHT // MIDNIGHT INDIGO & CYBER GLOW',
          material: 'MATERIAL YOU // M3 TONAL CONSOLE & EXPRESSIVE CURVES'
        };
        setTelemetry(`THEME SWITCHED // ${themeDescriptions[theme] || btn.textContent.trim().toUpperCase()}`);
      });
    });

    // Initialize Slider Callout Positions
    updateSliderCallout(masterVolSlider, calloutMasterVol, `${Math.round(masterVolSlider.value * 100)}%`);
    updateSliderCallout(bpmSlider, calloutBpm, `${state.bpm} BPM`);
    updateSliderCallout(swingSlider, calloutSwing, `${state.swing}%`);
    updateSliderCallout(djSweepSlider, calloutDJSweep, 'BYPASS');
    updateSliderCallout(delaySendSlider, calloutDelaySend, `${Math.round(delaySendSlider.value * 100)}%`);
  }

  // Boot Application
  function init() {
    renderSequencer();
    setupVisualizer();
    setupKeyboard();
    setupListeners();
    loadPreset('house');
    checkImportFromHash();
    resetTelemetry();
  }

  init();
});
