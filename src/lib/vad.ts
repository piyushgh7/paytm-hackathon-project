export interface VadOptions {
  /** Silence duration in ms after speaker stops before auto-send triggers (default: 2000ms) */
  silenceTimeoutMs?: number;
  /** Initial ambient noise calibration period in ms (default: 400ms) */
  calibrationMs?: number;
  /** Minimum speech-band energy (0-255 FFT scale) to ever consider as speech */
  minSpeechEnergy?: number;
  /** Minimum energy margin above ambient noise floor */
  minSpeechDelta?: number;
  /** Multiplicative SNR threshold above steady background noise floor */
  snrMultiplier?: number;
  /** Consecutive speech frames (or transcript activity) required to mark speaker active */
  speechAttackFrames?: number;
}

export interface VadSnapshot {
  isSpeechActive: boolean;
  hasSpoken: boolean;
  silenceElapsedMs: number;
  remainingAutoSendMs: number;
  shouldAutoSend: boolean;
  noiseFloor: number;
  speechThreshold: number;
  currentEnergy: number;
}

/**
 * Computes average energy specifically inside the human speech formant band (300 Hz - 3400 Hz)
 * from Web Audio AnalyserNode frequency byte data (0..255).
 * This naturally filters out low-frequency AC/fan rumble (< 250 Hz) and high-frequency hiss (> 4 kHz).
 */
export function computeSpeechBandEnergy(
  frequencyData: Uint8Array,
  sampleRate: number,
  fftSize: number
): number {
  if (frequencyData.length === 0 || sampleRate <= 0 || fftSize <= 0) return 0;

  const binHz = sampleRate / fftSize;
  const startBin = Math.max(1, Math.floor(300 / binHz));
  const endBin = Math.min(frequencyData.length - 1, Math.ceil(3400 / binHz));

  if (endBin < startBin) return 0;

  let sumSquares = 0;
  let count = 0;
  for (let i = startBin; i <= endBin; i++) {
    const val = frequencyData[i];
    sumSquares += val * val;
    count++;
  }

  return count > 0 ? Math.sqrt(sumSquares / count) : 0;
}

/**
 * Noise-adaptive Voice Activity Detector (VAD).
 *
 * Tracks a slow-adapting ambient background noise floor so continuous steady
 * background noise (fans, traffic hum, steady room chatter) is ignored and
 * does NOT reset the 3-second post-speech auto-send silence timer.
 */
export class NoiseAdaptiveVad {
  private readonly silenceTimeoutMs: number;
  private readonly calibrationMs: number;
  private readonly minSpeechEnergy: number;
  private readonly minSpeechDelta: number;
  private readonly snrMultiplier: number;
  private readonly speechAttackFrames: number;

  private startedAtMs: number | null = null;
  private lastSpeechAtMs: number | null = null;
  private noiseFloor = 12;
  private hasCalibratedSample = false;
  private hasSpoken = false;
  private consecutiveSpeechFrames = 0;
  private triggered = false;

  constructor(options: VadOptions = {}) {
    this.silenceTimeoutMs = options.silenceTimeoutMs ?? 2000;
    this.calibrationMs = options.calibrationMs ?? 400;
    this.minSpeechEnergy = options.minSpeechEnergy ?? 22;
    this.minSpeechDelta = options.minSpeechDelta ?? 13;
    this.snrMultiplier = options.snrMultiplier ?? 1.85;
    this.speechAttackFrames = options.speechAttackFrames ?? 2;
  }

  reset() {
    this.startedAtMs = null;
    this.lastSpeechAtMs = null;
    this.noiseFloor = 12;
    this.hasCalibratedSample = false;
    this.hasSpoken = false;
    this.consecutiveSpeechFrames = 0;
    this.triggered = false;
  }

  update(
    speechBandEnergy: number,
    timestampMs: number,
    hasNewTranscript = false
  ): VadSnapshot {
    if (this.startedAtMs === null) {
      this.startedAtMs = timestampMs;
    }

    const elapsedSinceStart = timestampMs - this.startedAtMs;
    const inCalibration = elapsedSinceStart < this.calibrationMs;

    if (!this.hasCalibratedSample) {
      this.noiseFloor = speechBandEnergy;
      this.hasCalibratedSample = true;
    } else if (inCalibration) {
      // Fast baseline acquisition during initial mic open
      this.noiseFloor = this.noiseFloor * 0.8 + speechBandEnergy * 0.2;
    }

    const speechThreshold = Math.max(
      this.minSpeechEnergy,
      this.noiseFloor * this.snrMultiplier,
      this.noiseFloor + this.minSpeechDelta
    );

    const energyExceedsSpeech = speechBandEnergy >= speechThreshold;

    // Update adaptive background noise floor ONLY when signal is steady / non-bursty.
    // If constant background noise increases slightly or persists steadily, adapt slowly
    // so steady noise stays below speechThreshold.
    if (!inCalibration && !energyExceedsSpeech) {
      const alpha = speechBandEnergy < this.noiseFloor ? 0.08 : 0.025;
      this.noiseFloor = this.noiseFloor * (1 - alpha) + speechBandEnergy * alpha;
    }

    if (energyExceedsSpeech || hasNewTranscript) {
      this.consecutiveSpeechFrames++;
    } else {
      this.consecutiveSpeechFrames = 0;
    }

    const isSpeechActive =
      hasNewTranscript || this.consecutiveSpeechFrames >= this.speechAttackFrames;

    if (isSpeechActive) {
      this.hasSpoken = true;
      this.lastSpeechAtMs = timestampMs;
    }

    const silenceElapsedMs =
      this.hasSpoken && this.lastSpeechAtMs !== null
        ? Math.max(0, timestampMs - this.lastSpeechAtMs)
        : 0;

    const remainingAutoSendMs = this.hasSpoken
      ? Math.max(0, this.silenceTimeoutMs - silenceElapsedMs)
      : this.silenceTimeoutMs;

    const shouldAutoSend =
      !this.triggered && this.hasSpoken && silenceElapsedMs >= this.silenceTimeoutMs;

    if (shouldAutoSend) {
      this.triggered = true;
    }

    return {
      isSpeechActive,
      hasSpoken: this.hasSpoken,
      silenceElapsedMs,
      remainingAutoSendMs,
      shouldAutoSend,
      noiseFloor: this.noiseFloor,
      speechThreshold,
      currentEnergy: speechBandEnergy,
    };
  }
}

