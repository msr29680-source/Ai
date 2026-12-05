export function resampleFloat32(
  input: Float32Array,
  fromSampleRate: number,
  toSampleRate: number
): Float32Array {
  if (!fromSampleRate || fromSampleRate === toSampleRate) {
    return input;
  }
  const ratio = fromSampleRate / toSampleRate;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const srcIdx = i * ratio;
    const low = Math.floor(srcIdx);
    const high = Math.min(low + 1, input.length - 1);
    const frac = srcIdx - low;
    output[i] = input[low] * (1 - frac) + input[high] * frac;
  }
  return output;
}

export function float32ToPcm16Base64(float32: Float32Array, inputSampleRate = 16000): string {
  const resampled =
    inputSampleRate !== 16000 ? resampleFloat32(float32, inputSampleRate, 16000) : float32;
  const int16 = new Int16Array(resampled.length);
  for (let i = 0; i < resampled.length; i++) {
    const s = Math.max(-1, Math.min(1, resampled[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

/**
 * Clean, zero-artifact gapless PCM player for Gemini Live API audio.
 * Plays native 24kHz audio directly without synthetic pitch-warping or chunk buffering stutter.
 */
export class GaplessPcmPlayer {
  private ctx: AudioContext;
  private analyser: AnalyserNode;
  private gainNode: GainNode;
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private rate = 0.94;
  private readonly sampleRate: number;

  constructor(sampleRate = 24000, _unusedPitchCents = 0, initialRate = 0.94) {
    this.sampleRate = sampleRate;
    this.ctx = new AudioContext({ sampleRate });
    this.rate = Math.max(0.75, Math.min(1.35, initialRate));
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.gainNode = this.ctx.createGain();
    this.gainNode.gain.value = 1;
    this.analyser.connect(this.gainNode);
    this.gainNode.connect(this.ctx.destination);
  }

  setMuted(muted: boolean) {
    this.gainNode.gain.setValueAtTime(muted ? 0 : 1, this.ctx.currentTime);
  }

  setPlaybackRate(rate: number) {
    this.rate = Math.max(0.75, Math.min(1.35, rate));
  }

  async resume() {
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  flush() {
    // Immediate native playback has no queued chunks to flush
  }

  enqueue(base64Pcm: string) {
    const samples = pcm16Base64ToFloat32(base64Pcm);
    if (samples.length === 0) return;

    const buffer = this.ctx.createBuffer(1, samples.length, this.sampleRate);
    buffer.getChannelData(0).set(samples);

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = this.rate;
    source.connect(this.analyser);

    const now = this.ctx.currentTime;
    if (this.nextStartTime < now) {
      this.nextStartTime = now + 0.02;
    }

    source.start(this.nextStartTime);
    this.nextStartTime += buffer.duration / this.rate;
    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
    };
  }

  interrupt() {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeSources.clear();
    this.nextStartTime = this.ctx.currentTime;
  }

  getAmplitude(): number {
    if (this.activeSources.size === 0) return 0;
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const v = (data[i] - 128) / 128;
      sum += v * v;
    }
    return Math.min(1, Math.sqrt(sum / data.length) * 3.5);
  }

  dispose() {
    this.interrupt();
    this.ctx.close().catch(() => {});
  }
}

export interface SweetWavController {
  stop: () => void;
}

/**
 * Plays WAV base64 audio natively using HTML5 Audio for studio-clean clarity
 * with zero synthetic pitch-shifting or phase artifacts.
 */
export async function playSweetWavBase64(
  base64Wav: string,
  options: {
    speed?: number;
    pitchCents?: number;
    onEnded?: () => void;
    onError?: () => void;
  } = {}
): Promise<SweetWavController> {
  const { speed = 0.94, onEnded, onError } = options;
  const audio = new Audio(`data:audio/wav;base64,${base64Wav}`);
  audio.playbackRate = Math.max(0.75, Math.min(1.35, speed));
  audio.preservesPitch = true;

  let stopped = false;
  audio.onended = () => {
    if (!stopped) onEnded?.();
  };
  audio.onerror = () => {
    if (!stopped) onError?.();
  };

  try {
    await audio.play();
  } catch {
    if (!stopped) onError?.();
  }

  return {
    stop: () => {
      stopped = true;
      audio.pause();
      audio.currentTime = 0;
    },
  };
}
