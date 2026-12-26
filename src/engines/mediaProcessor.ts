import { encodeWavFromChannelData } from '../core/wavEncoder';
import type { AudioTechnicalMeta } from './types';

function createAudioContext(): AudioContext {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Trình duyệt hiện tại không hỗ trợ Web Audio API.');
  }
  return new AudioCtx();
}

export function extractWaveformPeaks(buffer: AudioBuffer, barCount = 56): number[] {
  const channel = buffer.getChannelData(0);
  if (channel.length === 0) {
    return Array.from({ length: barCount }, () => 0.1);
  }
  const blockSize = Math.max(1, Math.floor(channel.length / barCount));
  const peaks: number[] = [];

  for (let i = 0; i < barCount; i += 1) {
    const start = i * blockSize;
    const end = Math.min(channel.length, start + blockSize);
    let maxAmp = 0;
    for (let j = start; j < end; j += 1) {
      const amp = Math.abs(channel[j]);
      if (amp > maxAmp) maxAmp = amp;
    }
    peaks.push(Math.max(0.08, Math.min(1, maxAmp)));
  }
  return peaks;
}

export async function decodeAudioMetadata(blob: Blob): Promise<AudioTechnicalMeta> {
  const ctx = createAudioContext();
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    return {
      durationSeconds: decoded.duration,
      sampleRate: decoded.sampleRate,
      channels: decoded.numberOfChannels,
      peaks: extractWaveformPeaks(decoded, 56),
    };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

export async function convertAudioBlobToWav(
  sourceBlob: Blob,
  onProgress?: (percent: number, detail: string) => void,
): Promise<Blob> {
  onProgress?.(15, 'Đang đọc dữ liệu âm thanh nguồn...');
  const ctx = createAudioContext();
  try {
    const arrayBuffer = await sourceBlob.arrayBuffer();
    onProgress?.(45, 'Đang giải mã PCM qua Web Audio API...');
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));

    const channels: Float32Array[] = [];
    for (let ch = 0; ch < decoded.numberOfChannels; ch += 1) {
      channels.push(decoded.getChannelData(ch));
    }

    onProgress?.(78, 'Đang đóng gói tiêu đề RIFF/WAVE 16-bit...');
    const wavBytes = encodeWavFromChannelData(channels, decoded.sampleRate);
    onProgress?.(100, 'Hoàn tất chuyển đổi WAV trên thiết bị.');
    return new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

export async function convertImageBlobToJpeg(imageBlob: Blob): Promise<Blob> {
  if (imageBlob.type === 'image/jpeg') {
    return imageBlob;
  }

  const bitmap = await createImageBitmap(imageBlob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Không thể khởi tạo Canvas 2D để xuất ảnh JPEG.');
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (!result) {
            reject(new Error('Không thể chuyển đổi ảnh bìa sang định dạng JPEG.'));
            return;
          }
          resolve(result);
        },
        'image/jpeg',
        0.92,
      );
    });
  } finally {
    bitmap.close();
  }
}

/**
 * Generates a real 4-second stereo harmonic chord progression via Web Audio math
 * and loads the local studio artwork as a real Blob so users can test
 * playback, WAV encoding, JPEG export, TXT lyrics, and JSZip offline.
 */
export async function createLocalTestTrackArtifacts(): Promise<{
  audioBlob: Blob;
  audioMeta: AudioTechnicalMeta;
  coverBlob: Blob | null;
}> {
  const sampleRate = 44100;
  const durationSeconds = 4;
  const frameCount = sampleRate * durationSeconds;
  const left = new Float32Array(frameCount);
  const right = new Float32Array(frameCount);

  const chordA = [261.63, 329.63, 392.0, 493.88];
  const chordB = [174.61, 220.0, 261.63, 329.63];

  for (let i = 0; i < frameCount; i += 1) {
    const t = i / sampleRate;
    const isSecondHalf = t >= 2.0;
    const localT = isSecondHalf ? t - 2.0 : t;
    const freqs = isSecondHalf ? chordB : chordA;

    const attack = Math.min(1, localT / 0.04);
    const decay = Math.exp(-localT * 1.15);
    const envelope = attack * decay * 0.22;

    let sampleL = 0;
    let sampleR = 0;
    for (let idx = 0; idx < freqs.length; idx += 1) {
      const f = freqs[idx];
      const tone = Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * f * 2 * t);
      const pan = idx % 2 === 0 ? 0.65 : 0.35;
      sampleL += tone * pan;
      sampleR += tone * (1 - pan);
    }

    left[i] = Math.max(-0.95, Math.min(0.95, sampleL * envelope));
    right[i] = Math.max(-0.95, Math.min(0.95, sampleR * envelope));
  }

  const wavBytes = encodeWavFromChannelData([left, right], sampleRate);
  const audioBlob = new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
  const audioMeta = await decodeAudioMetadata(audioBlob);

  let coverBlob: Blob | null = null;
  try {
    const resp = await fetch('/src/assets/images/studio_cover_default_1795451656021.jpg');
    if (resp.ok) {
      coverBlob = await resp.blob();
    }
  } catch {
    coverBlob = null;
  }

  return {
    audioBlob,
    audioMeta,
    coverBlob,
  };
}
