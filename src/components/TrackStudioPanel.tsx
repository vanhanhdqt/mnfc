import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileArchive,
  FileAudio,
  FileText,
  Film,
  Image as ImageIcon,
  Music2,
} from 'lucide-react';
import {
  formatByteSize,
  formatDuration,
  formatLyricsTxt,
  formatVietnamDateTime,
  formatVietnamNumber,
} from '../core/formatters';
import type { ExportFormatId } from '../core/historyStore';
import { calculateWavByteSize, sanitizeFilename } from '../core/wavEncoder';
import { convertAudioBlobToWav, convertImageBlobToJpeg } from '../engines/mediaProcessor';
import { fetchWithProgress } from '../engines/sunoProbe';
import type { ExportProgressState, StudioTrackSession } from '../engines/types';
import { exportTrackAsZip, triggerBlobDownload } from '../engines/zipExporter';
import { AudioPreviewPlayer } from './AudioPreviewPlayer';

const DEFAULT_COVER_PATH = '/src/assets/images/studio_cover_default_1795451656021.jpg';

interface TrackStudioPanelProps {
  track: StudioTrackSession;
  onUpdateTrackMeta: (patch: Partial<Pick<StudioTrackSession, 'title' | 'creator' | 'lyrics'>>) => void;
  onRecordExport: (format: ExportFormatId) => void;
}

export const TrackStudioPanel: React.FC<TrackStudioPanelProps> = ({
  track,
  onUpdateTrackMeta,
  onRecordExport,
}) => {
  const [coverImageFailed, setCoverImageFailed] = useState(false);
  const [progress, setProgress] = useState<ExportProgressState>({
    active: false,
    formatLabel: '',
    percent: 0,
    detail: '',
  });
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const baseName = sanitizeFilename(track.title, 'suno-track');

  const estimatedWavBytes = track.audioMeta
    ? calculateWavByteSize(
        Math.round(track.audioMeta.durationSeconds * track.audioMeta.sampleRate),
        track.audioMeta.channels,
      )
    : null;

  const playableOrConvertibleBlob =
    track.audioBlob ?? (track.audioSourceKind === 'video_demux' ? track.videoBlob : null);
  const isDemuxedFromVideo = !track.audioBlob && track.audioSourceKind === 'video_demux' && Boolean(track.videoBlob);

  const hasAudio = Boolean(track.audioBlob);
  const hasConvertibleAudio = Boolean(playableOrConvertibleBlob);
  const hasOriginalAudio = Boolean(track.originalAudioBlob);
  const hasVideo = Boolean(track.videoBlob || track.videoUrl);
  const hasCover = Boolean(track.coverBlob);
  const hasLyrics = Boolean(track.lyrics.trim());

  const runExportTask = async (
    formatId: ExportFormatId,
    formatLabel: string,
    task: () => Promise<void>,
  ) => {
    setFeedback(null);
    setProgress({
      active: true,
      formatLabel,
      percent: 10,
      detail: `Đang chuẩn bị xuất ${formatLabel}...`,
    });

    try {
      await task();
      onRecordExport(formatId);
      setFeedback({
        type: 'success',
        message: `Đã tạo và bắt đầu tải xuống ${formatLabel} thành công.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : `Không thể xuất định dạng ${formatLabel}. Vui lòng thử lại.`,
      });
    } finally {
      setProgress({
        active: false,
        formatLabel: '',
        percent: 0,
        detail: '',
      });
    }
  };

  const handleDownloadSourceAudio = () =>
    runExportTask('mp3', 'Âm thanh nguồn', async () => {
      if (!track.audioBlob) {
        throw new Error('Không có tệp âm thanh nguồn khả dụng.');
      }
      const ext = track.audioExtension || 'mp3';
      setProgress({
        active: true,
        formatLabel: 'Âm thanh nguồn',
        percent: 100,
        detail: 'Đang lưu tệp âm thanh nguồn...',
      });
      triggerBlobDownload(track.audioBlob, `${baseName}.${ext}`);
    });

  const handleDownloadWav = () =>
    runExportTask('wav', 'WAV (Chuyển đổi trên trình duyệt)', async () => {
      if (!playableOrConvertibleBlob) {
        throw new Error('Không có nguồn âm thanh để chuyển đổi sang WAV.');
      }
      const wavBlob = await convertAudioBlobToWav(playableOrConvertibleBlob, (percent, detail) => {
        setProgress({
          active: true,
          formatLabel: 'WAV (Chuyển đổi trên trình duyệt)',
          percent,
          detail,
        });
      });
      triggerBlobDownload(
        wavBlob,
        isDemuxedFromVideo ? `${baseName}_tach-tu-mp4-16bit.wav` : `${baseName}_chuyen-doi-16bit.wav`,
      );
    });

  const handleDownloadOriginalAudio = () =>
    runExportTask('original', 'Âm thanh gốc', async () => {
      if (!track.originalAudioBlob) {
        throw new Error('Nguồn này không cung cấp tệp âm thanh gốc riêng biệt.');
      }
      const ext = track.originalAudioExtension || 'wav';
      triggerBlobDownload(track.originalAudioBlob, `${baseName}_original.${ext}`);
    });

  const handleDownloadVideo = () =>
    runExportTask('mp4', 'Video MP4', async () => {
      if (track.videoBlob) {
        triggerBlobDownload(track.videoBlob, `${baseName}.mp4`);
        return;
      }
      if (!track.videoUrl) {
        throw new Error('Nguồn không cung cấp luồng video MP4.');
      }
      const controller = new AbortController();
      const fetched = await fetchWithProgress(
        track.videoUrl,
        controller.signal,
        (percent, detail) => {
          setProgress({
            active: true,
            formatLabel: 'Video MP4',
            percent,
            detail,
          });
        },
        'Đang tải video MP4 từ CDN',
      );
      triggerBlobDownload(fetched.blob, `${baseName}.mp4`);
    });

  const handleDownloadCover = () =>
    runExportTask('jpeg', 'Ảnh bìa JPEG', async () => {
      if (!track.coverBlob) {
        throw new Error('Không có ảnh bìa khả dụng để xuất JPEG.');
      }
      setProgress({
        active: true,
        formatLabel: 'Ảnh bìa JPEG',
        percent: 60,
        detail: 'Đang chuẩn hóa ảnh sang JPEG...',
      });
      const jpegBlob = await convertImageBlobToJpeg(track.coverBlob);
      triggerBlobDownload(jpegBlob, `${baseName}_cover.jpg`);
    });

  const handleDownloadLyrics = () =>
    runExportTask('txt', 'Lời bài hát TXT', async () => {
      const content = formatLyricsTxt({
        title: track.title,
        creator: track.creator,
        sourceUrl: track.sourceUrl,
        lyrics: track.lyrics,
        exportedAtIso: new Date().toISOString(),
      });
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      triggerBlobDownload(blob, `${baseName}_lyrics.txt`);
    });

  const handleDownloadZip = () =>
    runExportTask('zip', 'Gói lưu trữ (.ZIP)', async () => {
      const result = await exportTrackAsZip(track, (percent, detail) => {
        setProgress({
          active: true,
          formatLabel: 'Gói lưu trữ (.ZIP)',
          percent,
          detail,
        });
      });
      triggerBlobDownload(result.zipBlob, result.filename);
    });

  const coverSrc = track.coverPreviewUrl || DEFAULT_COVER_PATH;

  return (
    <section
      aria-label="Thông tin bài hát và tùy chọn xuất tệp"
      className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-8"
    >
      {/* Track overview + editable metadata */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-4">
          <div className="aspect-square w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
            {!coverImageFailed ? (
              <img
                src={coverSrc}
                alt={`Ảnh bìa của ${track.title}`}
                referrerPolicy="no-referrer"
                onError={() => setCoverImageFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-100 p-4 text-center text-slate-500">
                <Music2 className="h-10 w-10 text-slate-400" />
                <span className="text-xs font-medium">{track.title}</span>
              </div>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span>
              {track.sourceKind === 'local_synthesized'
                ? 'Âm thanh kiểm thử Web Audio'
                : track.sourceKind === 'local_file'
                  ? 'Tệp cục bộ trên thiết bị'
                  : 'Liên kết công khai'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatVietnamDateTime(track.createdAtIso)}</span>
          </div>
        </div>

        <div className="lg:col-span-8 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="track-title-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Tên bài hát
              </label>
              <input
                id="track-title-input"
                type="text"
                value={track.title}
                onChange={(e) => onUpdateTrackMeta({ title: e.target.value })}
                placeholder="Nhập tên bài hát..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
            </div>

            <div>
              <label
                htmlFor="track-creator-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Người sáng tạo / Nghệ sĩ
              </label>
              <input
                id="track-creator-input"
                type="text"
                value={track.creator}
                onChange={(e) => onUpdateTrackMeta({ creator: e.target.value })}
                placeholder="Tên tác giả..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
            </div>
          </div>

          {track.audioMeta && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
              <span>Thời lượng: {formatDuration(track.audioMeta.durationSeconds)}</span>
              <span aria-hidden="true">·</span>
              <span>Tần số mẫu: {formatVietnamNumber(track.audioMeta.sampleRate)} Hz</span>
              <span aria-hidden="true">·</span>
              <span>{track.audioMeta.channels === 2 ? 'Stereo (2 kênh)' : `${track.audioMeta.channels} kênh`}</span>
              <span aria-hidden="true">·</span>
              <span>
                {isDemuxedFromVideo ? 'Dung lượng Video MP4: ' : 'Dung lượng nguồn: '}
                {formatByteSize(track.audioBlob?.size ?? track.videoBlob?.size)}
              </span>
            </div>
          )}

          {track.styleTags && (
            <p className="text-xs text-slate-600 leading-relaxed">
              <span className="font-semibold text-slate-800">Phong cách: </span>
              {track.styleTags}
            </p>
          )}

          <AudioPreviewPlayer
            audioBlob={playableOrConvertibleBlob}
            peaks={track.audioMeta?.peaks ?? null}
            knownDurationSeconds={track.audioMeta?.durationSeconds ?? null}
            title={track.title}
            unavailableNote={track.audioAccessNote}
            sourceNote={isDemuxedFromVideo ? track.audioAccessNote : null}
          />

          <div>
            <label
              htmlFor="track-lyrics-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Lời bài hát (dùng để xuất tệp TXT)
            </label>
            <textarea
              id="track-lyrics-input"
              rows={4}
              value={track.lyrics}
              onChange={(e) => onUpdateTrackMeta({ lyrics: e.target.value })}
              placeholder="Chưa có lời bài hát. Bạn có thể dán hoặc nhập lời bài hát tại đây để xuất tệp .TXT..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
            />
          </div>
        </div>
      </div>

      <div className="border-t border-slate-200 pt-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Định dạng xuất dữ liệu đã kiểm chứng</h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Chỉ các định dạng có dữ liệu thật mới được kích hoạt. WAV được chuyển đổi trực tiếp trên trình duyệt.
            </p>
          </div>

          <button
            type="button"
            disabled={progress.active || (!hasConvertibleAudio && !hasOriginalAudio && !hasVideo && !hasCover && !hasLyrics)}
            onClick={handleDownloadZip}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-amber-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
          >
            <FileArchive className="h-4 w-4" />
            <span>Tải tất cả (.ZIP)</span>
          </button>
        </div>

        {/* Export Progress Bar */}
        {progress.active && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-2"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-amber-900">
              <span>{progress.detail}</span>
              <span className="tabular-nums">{progress.percent}%</span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={progress.percent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 w-full overflow-hidden rounded-full bg-amber-200"
            >
              <div
                className="h-full bg-amber-600 transition-all duration-150"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </div>
        )}

        {/* Export Result Feedback */}
        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
            ) : (
              <AlertCircle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* 6 Format Cards Grid */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* 1. Source MP3 / Audio */}
          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <FileAudio className="h-4 w-4 text-slate-700" />
                <span>MP3 / Âm thanh nguồn</span>
              </div>
              <p className="text-xs text-slate-600 tabular-nums">
                {hasAudio
                  ? `Định dạng: ${(track.audioExtension || 'MP3').toUpperCase()} · ${formatByteSize(track.audioBlob?.size)}`
                  : isDemuxedFromVideo
                    ? 'Khóa luồng rời — đã tách âm từ MP4 sang WAV bên cạnh'
                    : track.audioAccessNote?.includes('/api/forbidden')
                      ? 'Suno khóa luồng âm thanh rời (/api/forbidden)'
                      : 'Nguồn không mở luồng âm thanh rời'}
              </p>
            </div>
            <button
              type="button"
              disabled={!hasAudio || progress.active}
              onClick={handleDownloadSourceAudio}
              className="mt-4 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{hasAudio ? `Tải ${(track.audioExtension || 'MP3').toUpperCase()}` : 'Không khả dụng'}</span>
            </button>
          </div>

          {/* 2. Browser-Converted WAV */}
          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <FileAudio className="h-4 w-4 text-amber-700" />
                <span>WAV (Chuyển đổi trình duyệt)</span>
              </div>
              <p className="text-xs text-slate-600 tabular-nums">
                {hasConvertibleAudio
                  ? isDemuxedFromVideo
                    ? `PCM 16-bit tách từ Video MP4 (~${formatByteSize(estimatedWavBytes)}) — không phải bản master gốc`
                    : `PCM 16-bit chuyển đổi từ nguồn (~${formatByteSize(estimatedWavBytes)}) — không phải bản master gốc`
                  : 'Cần có tệp âm thanh hoặc video MP4 để giải mã'}
              </p>
            </div>
            <button
              type="button"
              disabled={!hasConvertibleAudio || progress.active}
              onClick={handleDownloadWav}
              className="mt-4 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Tải WAV (Chuyển đổi)</span>
            </button>
          </div>

          {/* 3. Original Audio */}
          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Music2 className="h-4 w-4 text-slate-700" />
                <span>Âm thanh gốc (Original)</span>
              </div>
              <p className="text-xs text-slate-600 tabular-nums">
                {hasOriginalAudio
                  ? `Bản gốc do nguồn cung cấp · ${formatByteSize(track.originalAudioBlob?.size)}`
                  : 'Nguồn không cung cấp tệp âm thanh gốc riêng'}
              </p>
            </div>
            <button
              type="button"
              disabled={!hasOriginalAudio || progress.active}
              onClick={handleDownloadOriginalAudio}
              className="mt-4 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{hasOriginalAudio ? 'Tải bản gốc' : 'Không khả dụng'}</span>
            </button>
          </div>

          {/* 4. MP4 Video */}
          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Film className="h-4 w-4 text-slate-700" />
                <span>Video MP4</span>
              </div>
              <p className="text-xs text-slate-600 tabular-nums">
                {hasVideo
                  ? `Tệp video MP4 sẵn có · ${formatByteSize(track.videoBlob?.size ?? track.videoSizeBytes)}`
                  : 'Bài hát này chưa có Video MP4 từ Suno'}
              </p>
            </div>
            <button
              type="button"
              disabled={!hasVideo || progress.active}
              onClick={handleDownloadVideo}
              className="mt-4 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{hasVideo ? 'Tải MP4' : 'Không có video'}</span>
            </button>
          </div>

          {/* 5. Cover JPEG */}
          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ImageIcon className="h-4 w-4 text-slate-700" />
                <span>Ảnh bìa JPEG</span>
              </div>
              <p className="text-xs text-slate-600 tabular-nums">
                {hasCover
                  ? `Ảnh bìa sẵn sàng xuất .JPG · ${formatByteSize(track.coverBlob?.size)}`
                  : 'Chưa có ảnh bìa đính kèm từ nguồn'}
              </p>
            </div>
            <button
              type="button"
              disabled={!hasCover || progress.active}
              onClick={handleDownloadCover}
              className="mt-4 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{hasCover ? 'Tải JPEG' : 'Chưa có ảnh bìa'}</span>
            </button>
          </div>

          {/* 6. Lyrics TXT */}
          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <FileText className="h-4 w-4 text-slate-700" />
                <span>Lời bài hát TXT</span>
              </div>
              <p className="text-xs text-slate-600 tabular-nums">
                {hasLyrics
                  ? `Văn bản UTF-8 (${formatVietnamNumber(track.lyrics.trim().length)} ký tự)`
                  : 'Nhập hoặc dán lời bài hát ở khung trên để xuất .TXT'}
              </p>
            </div>
            <button
              type="button"
              disabled={!hasLyrics || progress.active}
              onClick={handleDownloadLyrics}
              className="mt-4 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{hasLyrics ? 'Tải TXT' : 'Chưa có lời'}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
