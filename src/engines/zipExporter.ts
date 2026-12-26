import JSZip from 'jszip';
import { formatLyricsTxt } from '../core/formatters';
import { sanitizeFilename } from '../core/wavEncoder';
import { convertAudioBlobToWav, convertImageBlobToJpeg } from './mediaProcessor';
import { fetchWithProgress } from './sunoProbe';
import type { StudioTrackSession } from './types';

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 4000);
}

export async function exportTrackAsZip(
  track: StudioTrackSession,
  onProgress?: (percent: number, detail: string) => void,
): Promise<{ zipBlob: Blob; fileCount: number; filename: string }> {
  const zip = new JSZip();
  const baseName = sanitizeFilename(track.title, 'suno-track');
  let fileCount = 0;

  onProgress?.(5, 'Đang chuẩn bị gói lưu trữ ZIP...');

  if (track.audioBlob) {
    const ext = track.audioExtension || 'mp3';
    zip.file(`${baseName}_nguon.${ext}`, track.audioBlob);
    fileCount += 1;

    if (ext !== 'wav') {
      const wavBlob = await convertAudioBlobToWav(track.audioBlob, (pct, detail) => {
        onProgress?.(Math.round(10 + pct * 0.4), detail);
      });
      zip.file(`${baseName}_chuyen-doi-16bit.wav`, wavBlob);
      fileCount += 1;
    } else {
      zip.file(`${baseName}_16bit.wav`, track.audioBlob);
      fileCount += 1;
    }
  }

  if (track.originalAudioBlob) {
    const origExt = track.originalAudioExtension || 'wav';
    zip.file(`${baseName}_original.${origExt}`, track.originalAudioBlob);
    fileCount += 1;
  }

  let videoBlobToPack = track.videoBlob;
  if (!videoBlobToPack && track.videoUrl) {
    onProgress?.(52, 'Đang tải luồng video MP4 để đóng gói...');
    const controller = new AbortController();
    const fetchedVideo = await fetchWithProgress(
      track.videoUrl,
      controller.signal,
      (pct, detail) => onProgress?.(Math.round(52 + pct * 0.18), detail),
      'Đang tải video MP4',
    );
    videoBlobToPack = fetchedVideo.blob;
  }

  if (videoBlobToPack) {
    onProgress?.(72, 'Đang thêm tệp video MP4...');
    zip.file(`${baseName}.mp4`, videoBlobToPack);
    fileCount += 1;

    if (!track.audioBlob && track.audioSourceKind === 'video_demux') {
      try {
        const wavFromVideo = await convertAudioBlobToWav(videoBlobToPack, (pct, detail) => {
          onProgress?.(Math.round(72 + pct * 0.05), detail);
        });
        zip.file(`${baseName}_tach-tu-mp4-16bit.wav`, wavFromVideo);
        fileCount += 1;
      } catch {
        // Ignore if browser fails to decode audio track from MP4 during ZIP packaging
      }
    }
  }

  if (track.coverBlob) {
    onProgress?.(78, 'Đang chuyển đổi ảnh bìa JPEG...');
    const jpegBlob = await convertImageBlobToJpeg(track.coverBlob);
    zip.file(`${baseName}_cover.jpg`, jpegBlob);
    fileCount += 1;
  }

  if (track.lyrics.trim()) {
    onProgress?.(82, 'Đang đóng gói lời bài hát UTF-8...');
    const txtContent = formatLyricsTxt({
      title: track.title,
      creator: track.creator,
      sourceUrl: track.sourceUrl,
      lyrics: track.lyrics,
      exportedAtIso: new Date().toISOString(),
    });
    zip.file(`${baseName}_lyrics.txt`, txtContent);
    fileCount += 1;
  }

  if (fileCount === 0) {
    throw new Error('Không có tài nguyên hợp lệ nào để nén thành tệp ZIP.');
  }

  const manifest = {
    studio: 'Suno Downloader Studio V1',
    title: track.title,
    creator: track.creator,
    styleTags: track.styleTags || '',
    sourceUrl: track.sourceUrl,
    sourceKind: track.sourceKind,
    exportedAt: new Date().toISOString(),
    note: 'Các tệp WAV chuyển đổi được tạo bằng Web Audio API trên trình duyệt từ nguồn âm thanh hiện có, không phải bản master gốc từ nhà sản xuất.',
  };
  zip.file('metadata.json', JSON.stringify(manifest, null, 2));

  onProgress?.(85, 'Đang nén dữ liệu ZIP trên thiết bị...');
  const zipBlob = await zip.generateAsync(
    {
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    },
    (meta) => {
      const pct = Math.min(99, 85 + Math.round(meta.percent * 0.14));
      onProgress?.(pct, `Đang nén gói ZIP (${Math.round(meta.percent)}%)...`);
    },
  );

  onProgress?.(100, 'Hoàn tất đóng gói tệp ZIP.');
  return {
    zipBlob,
    fileCount,
    filename: `${baseName}_SunoStudio.zip`,
  };
}
