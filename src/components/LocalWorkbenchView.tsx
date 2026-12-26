import React, { useEffect, useState } from 'react';
import { AudioWaveform, FileAudio, Image as ImageIcon, Loader2, Upload } from 'lucide-react';
import type { ExportFormatId, HistoryRecord } from '../core/historyStore';
import { createLocalTestTrackArtifacts, decodeAudioMetadata } from '../engines/mediaProcessor';
import type { StudioTrackSession } from '../engines/types';
import { TrackStudioPanel } from './TrackStudioPanel';

interface LocalWorkbenchViewProps {
  onAddHistoryRecord: (record: HistoryRecord) => void;
  onRecordExport: (recordId: string, format: ExportFormatId) => void;
}

export const LocalWorkbenchView: React.FC<LocalWorkbenchViewProps> = ({
  onAddHistoryRecord,
  onRecordExport,
}) => {
  const [localTrack, setLocalTrack] = useState<StudioTrackSession | null>(null);
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const currentUrl = localTrack?.coverPreviewUrl;
    return () => {
      if (currentUrl && currentUrl.startsWith('blob:')) {
        URL.revokeObjectURL(currentUrl);
      }
    };
  }, [localTrack?.coverPreviewUrl]);

  const handleAudioUpload = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setIsLoading(true);

    try {
      const extMatch = file.name.toLowerCase().match(/\.([a-z0-9]+)$/);
      const ext = extMatch ? extMatch[1] : 'mp3';
      const audioMeta = await decodeAudioMetadata(file);
      const baseTitle = file.name.replace(/\.[^.]+$/, '') || 'Bản nhạc tải lên';
      const nowIso = new Date().toISOString();
      const historyId = `local-${Date.now()}`;

      const nextTrack: StudioTrackSession = {
        id: historyId,
        sourceKind: 'local_file',
        sourceUrl: `local://${file.name}`,
        linkType: 'local',
        title: localTrack?.title || baseTitle,
        creator: localTrack?.creator || 'Tệp cục bộ từ người dùng',
        lyrics: localTrack?.lyrics || '',
        createdAtIso: nowIso,
        audioBlob: file,
        audioFileName: file.name,
        audioMimeType: file.type || 'audio/mpeg',
        audioExtension: ext,
        originalAudioBlob: localTrack?.originalAudioBlob ?? null,
        originalAudioExtension: localTrack?.originalAudioExtension ?? null,
        audioMeta,
        coverBlob: localTrack?.coverBlob ?? null,
        coverPreviewUrl: localTrack?.coverPreviewUrl ?? null,
        videoBlob: localTrack?.videoBlob ?? null,
        videoFileName: localTrack?.videoFileName ?? null,
      };

      setLocalTrack(nextTrack);
      setActiveHistoryId(historyId);
      onAddHistoryRecord({
        id: historyId,
        analyzedAt: nowIso,
        sourceUrl: `local://${file.name}`,
        linkType: 'local',
        title: nextTrack.title,
        creator: nextTrack.creator,
        status: 'local_studio',
        statusDetail: `Tệp cục bộ (${ext.toUpperCase()})`,
        exportedFormats: [],
        audioBytes: file.size,
      });
    } catch {
      setErrorMsg(
        'Không thể giải mã tệp âm thanh này. Hãy chọn định dạng MP3, WAV, OGG hoặc M4A hợp lệ.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleCoverUpload = (file: File | undefined) => {
    if (!file || !localTrack) return;
    setErrorMsg(null);
    const previewUrl = URL.createObjectURL(file);
    setLocalTrack((prev) =>
      prev
        ? {
            ...prev,
            coverBlob: file,
            coverPreviewUrl: previewUrl,
          }
        : prev,
    );
  };

  const handleVideoUpload = (file: File | undefined) => {
    if (!file || !localTrack) return;
    setErrorMsg(null);
    setLocalTrack((prev) =>
      prev
        ? {
            ...prev,
            videoBlob: file,
            videoFileName: file.name,
          }
        : prev,
    );
  };

  const handleLyricsFileUpload = async (file: File | undefined) => {
    if (!file || !localTrack) return;
    setErrorMsg(null);
    const text = await file.text();
    setLocalTrack((prev) => (prev ? { ...prev, lyrics: text } : prev));
  };

  const handleGenerateTestTrack = async () => {
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const { audioBlob, audioMeta, coverBlob } = await createLocalTestTrackArtifacts();
      const nowIso = new Date().toISOString();
      const historyId = `synth-${Date.now()}`;
      const coverPreviewUrl = coverBlob ? URL.createObjectURL(coverBlob) : null;

      const sampleLyrics = [
        '[Intro]',
        'Âm thanh kiểm thử Web Audio API được tạo trực tiếp trên thiết bị.',
        '',
        '[Verse 1]',
        'Hợp âm Đô trưởng bảy vang lên rõ nét,',
        'Sẵn sàng kiểm chứng bộ chuyển đổi WAV 16-bit và đóng gói ZIP.',
      ].join('\n');

      const track: StudioTrackSession = {
        id: historyId,
        sourceKind: 'local_synthesized',
        sourceUrl: 'webaudio://kiem-thu-cuc-bo',
        linkType: 'local',
        title: 'Bản kiểm thử Hòa âm Studio',
        creator: 'Web Audio Synthesizer (Cục bộ)',
        lyrics: sampleLyrics,
        createdAtIso: nowIso,
        audioBlob,
        audioFileName: 'kiem-thu-hoa-am.wav',
        audioMimeType: 'audio/wav',
        audioExtension: 'wav',
        originalAudioBlob: audioBlob,
        originalAudioExtension: 'wav',
        audioMeta,
        coverBlob,
        coverPreviewUrl,
        videoBlob: null,
        videoFileName: null,
      };

      setLocalTrack(track);
      setActiveHistoryId(historyId);
      onAddHistoryRecord({
        id: historyId,
        analyzedAt: nowIso,
        sourceUrl: track.sourceUrl,
        linkType: 'local',
        title: track.title,
        creator: track.creator,
        status: 'local_studio',
        statusDetail: 'Âm thanh kiểm thử Web Audio (4 giây)',
        exportedFormats: [],
        audioBytes: audioBlob.size,
      });
    } catch {
      setErrorMsg('Không thể khởi tạo bản âm thanh kiểm thử Web Audio trên trình duyệt này.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-2xl space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Xử lý &amp; chuyển đổi tệp cục bộ
            </h1>
            <p className="text-sm text-slate-600">
              Nạp tệp âm thanh bạn đã tải chính thức từ Suno để chuyển đổi WAV 16-bit, chuẩn hóa ảnh bìa JPEG, đính kèm lời TXT và đóng gói lưu trữ .ZIP ngay trên trình duyệt.
            </p>
          </div>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => void handleGenerateTestTrack()}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <AudioWaveform className="h-4 w-4 text-amber-700" />
            )}
            <span>Tạo âm thanh kiểm thử Web Audio (4 giây)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex cursor-pointer flex-col items-start gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 transition-colors hover:border-amber-500 hover:bg-amber-50/40">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FileAudio className="h-4 w-4 text-amber-700" />
              <span>1. Chọn tệp âm thanh *</span>
            </div>
            <span className="text-xs text-slate-600">MP3, WAV, OGG, M4A</span>
            <input
              type="file"
              accept="audio/*"
              onChange={(e) => void handleAudioUpload(e.target.files?.[0])}
              className="sr-only"
            />
          </label>

          <label
            className={`flex flex-col items-start gap-2 rounded-lg border border-dashed p-4 transition-colors ${
              localTrack
                ? 'cursor-pointer border-slate-300 bg-slate-50 hover:border-amber-500 hover:bg-amber-50/40'
                : 'cursor-not-allowed border-slate-200 bg-slate-100/70 opacity-60'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ImageIcon className="h-4 w-4 text-slate-700" />
              <span>2. Đính kèm ảnh bìa</span>
            </div>
            <span className="text-xs text-slate-600">JPG, PNG, WEBP</span>
            <input
              type="file"
              accept="image/*"
              disabled={!localTrack}
              onChange={(e) => handleCoverUpload(e.target.files?.[0])}
              className="sr-only"
            />
          </label>

          <label
            className={`flex flex-col items-start gap-2 rounded-lg border border-dashed p-4 transition-colors ${
              localTrack
                ? 'cursor-pointer border-slate-300 bg-slate-50 hover:border-amber-500 hover:bg-amber-50/40'
                : 'cursor-not-allowed border-slate-200 bg-slate-100/70 opacity-60'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Upload className="h-4 w-4 text-slate-700" />
              <span>3. Đính kèm lời (.TXT)</span>
            </div>
            <span className="text-xs text-slate-600">Tệp văn bản UTF-8</span>
            <input
              type="file"
              accept=".txt,text/plain"
              disabled={!localTrack}
              onChange={(e) => void handleLyricsFileUpload(e.target.files?.[0])}
              className="sr-only"
            />
          </label>

          <label
            className={`flex flex-col items-start gap-2 rounded-lg border border-dashed p-4 transition-colors ${
              localTrack
                ? 'cursor-pointer border-slate-300 bg-slate-50 hover:border-amber-500 hover:bg-amber-50/40'
                : 'cursor-not-allowed border-slate-200 bg-slate-100/70 opacity-60'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Upload className="h-4 w-4 text-slate-700" />
              <span>4. Đính kèm video (.MP4)</span>
            </div>
            <span className="text-xs text-slate-600">Tùy chọn nếu có video</span>
            <input
              type="file"
              accept="video/mp4"
              disabled={!localTrack}
              onChange={(e) => handleVideoUpload(e.target.files?.[0])}
              className="sr-only"
            />
          </label>
        </div>

        {errorMsg && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
            {errorMsg}
          </p>
        )}
      </section>

      {localTrack && (
        <TrackStudioPanel
          track={localTrack}
          onUpdateTrackMeta={(patch) =>
            setLocalTrack((prev) => (prev ? { ...prev, ...patch } : prev))
          }
          onRecordExport={(format) => {
            if (activeHistoryId) {
              onRecordExport(activeHistoryId, format);
            }
          }}
        />
      )}
    </div>
  );
};
