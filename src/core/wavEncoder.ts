export function sanitizeFilename(input: string, fallback = 'suno-track'): string {
  const normalized = input
    .normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) {
    return fallback;
  }

  return normalized.slice(0, 80);
}

export function calculateWavByteSize(sampleCountPerChannel: number, numChannels: number): number {
  const safeFrames = Math.max(0, Math.floor(sampleCountPerChannel));
  const safeChannels = Math.max(1, Math.floor(numChannels));
  return 44 + safeFrames * safeChannels * 2;
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/**
 * Encodes floating-point PCM channel arrays [-1.0, 1.0] into a standard
 * 16-bit little-endian RIFF/WAVE byte buffer.
 */
export function encodeWavFromChannelData(
  channels: readonly Float32Array[],
  sampleRate: number,
): Uint8Array {
  if (channels.length === 0) {
    throw new Error('Không có dữ liệu kênh âm thanh để mã hóa WAV.');
  }
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error('Tần số lấy mẫu không hợp lệ.');
  }

  const numChannels = channels.length;
  const frameCount = channels[0].length;
  for (let c = 1; c < numChannels; c += 1) {
    if (channels[c].length !== frameCount) {
      throw new Error('Độ dài các kênh âm thanh không đồng nhất.');
    }
  }

  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = Math.round(sampleRate) * blockAlign;
  const dataByteLength = frameCount * blockAlign;
  const totalBytes = 44 + dataByteLength;

  const buffer = new ArrayBuffer(totalBytes);
  const view = new DataView(buffer);

  // RIFF chunk descriptor
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(view, 8, 'WAVE');

  // fmt sub-chunk
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM subchunk size
  view.setUint16(20, 1, true); // AudioFormat 1 = Linear PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, Math.round(sampleRate), true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // BitsPerSample

  // data sub-chunk
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < frameCount; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const rawSample = channels[ch][i];
      const clamped = Number.isFinite(rawSample) ? Math.max(-1, Math.min(1, rawSample)) : 0;
      const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
      view.setInt16(offset, int16, true);
      offset += 2;
    }
  }

  return new Uint8Array(buffer);
}
