import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  Link2,
  Loader2,
  RotateCw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { ExportFormatId, HistoryRecord } from '../core/historyStore';
import { parseSunoUrl } from '../core/sunoUrl';
import { probeSunoResource } from '../engines/sunoProbe';
import type { ProbeDiagnostic, StudioTrackSession } from '../engines/types';
import { TrackStudioPanel } from './TrackStudioPanel';

interface AnalyzerViewProps {
  urlInput: string;
  urlInputRef: React.RefObject<HTMLInputElement | null>;
  onChangeUrlInput: (next: string) => void;
  onAddHistoryRecord: (record: HistoryRecord) => void;
  onRecordExport: (recordId: string, format: ExportFormatId) => void;
  onOpenLocalWorkbench: () => void;
}

export const AnalyzerView: React.FC<AnalyzerViewProps> = ({
  urlInput,
  urlInputRef,
  onChangeUrlInput,
  onAddHistoryRecord,
  onRecordExport,
  onOpenLocalWorkbench,
}) => {
  const abortControllerRef = useRef<AbortController | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isProbing, setIsProbing] = useState(false);
  const [probeProgress, setProbeProgress] = useState<{ percent: number; detail: string }>({
    percent: 0,
    detail: '',
  });
  const [diagnostic, setDiagnostic] = useState<ProbeDiagnostic | null>(null);
  const [loadedTrack, setLoadedTrack] = useState<StudioTrackSession | null>(null);
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);

  const livePreview = useMemo(() => {
    if (!urlInput.trim()) return null;
    return parseSunoUrl(urlInput);
  }, [urlInput]);

  const handleCancelProbe = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsProbing(false);
  };

  const executeProbe = async (targetUrl: string) => {
    setValidationError(null);
    setDiagnostic(null);
    setLoadedTrack(null);

    const parsed = parseSunoUrl(targetUrl);
    if (!parsed.valid) {
      setValidationError(parsed.message);
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, 20000);

    setIsProbing(true);
    setProbeProgress({ percent: 8, detail: 'Đang kết nối tới Suno public API...' });

    try {
      const result = await probeSunoResource(parsed, controller.signal, (percent, detail) => {
        setProbeProgress({ percent, detail });
      });

      const historyId = `probe-${Date.now()}`;
      setActiveHistoryId(historyId);

      if (result.ok) {
        setLoadedTrack(result.track);
        onAddHistoryRecord({
          id: historyId,
          analyzedAt: result.track.createdAtIso,
          sourceUrl: parsed.normalizedUrl,
          linkType: parsed.linkType,
          title: result.track.title,
          creator: result.track.creator,
          status: 'ready',
          statusDetail: 'Đã kiểm chứng nguồn âm thanh công khai',
          exportedFormats: [],
          audioBytes: result.track.audioBlob?.size ?? null,
        });
      } else {
        setDiagnostic(result);
        onAddHistoryRecord({
          id: historyId,
          analyzedAt: new Date().toISOString(),
          sourceUrl: parsed.normalizedUrl,
          linkType: parsed.linkType,
          title: `Liên kết ${parsed.trackId}`,
          creator: parsed.host,
          status: result.status,
          statusDetail: result.reasonTitle,
          exportedFormats: [],
          audioBytes: null,
        });
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsProbing(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeProbe(urlInput);
  };

  return (
    <div className="space-y-8">
      {/* Primary Workspace Header & Input Form */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
        <div className="max-w-3xl space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Phân tích &amp; tải tài nguyên bài hát Suno
          </h1>
          <p className="text-sm sm:text-base text-slate-600">
            Kiểm tra cấu trúc liên kết, xác minh khả năng đọc dữ liệu trực tiếp theo chuẩn CORS trên trình duyệt và chuyển đổi sang WAV hoặc nén gói ZIP ngay trên thiết bị của bạn.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          <label
            htmlFor="suno-url-input"
            className="block text-xs font-semibold text-slate-700"
          >
            Dán liên kết bài hát Suno (/song, /s, /hook) hoặc URL tệp media trực tiếp
          </label>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
            <div className="relative flex-1">
              <Link2
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                ref={urlInputRef}
                id="suno-url-input"
                type="url"
                value={urlInput}
                onChange={(e) => {
                  onChangeUrlInput(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="https://suno.com/song/..."
                className="min-h-[46px] w-full rounded-lg border border-slate-300 bg-white pl-10 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
              />
              {urlInput && (
                <button
                  type="button"
                  aria-label="Xóa đường dẫn vừa nhập"
                  onClick={() => {
                    onChangeUrlInput('');
                    setValidationError(null);
                    setDiagnostic(null);
                  }}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={isProbing}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
            >
              {isProbing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang kiểm tra...</span>
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  <span>Phân tích bài hát</span>
                </>
              )}
            </button>
          </div>

          {/* Unboxed inline metadata preview (zero pills) */}
          {livePreview && livePreview.valid && !validationError && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
              <span className="font-semibold text-slate-800">Nhận diện: {livePreview.linkTypeLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Mã: {livePreview.trackId}</span>
              <span aria-hidden="true">·</span>
              <span>Máy chủ: {livePreview.host}</span>
            </div>
          )}

          {/* Validation Error Banner */}
          {validationError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
            >
              <AlertTriangle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}

          {/* Quick-fill pattern testers */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs text-slate-600">
            <span>Kiểm tra nhanh với liên kết thật:</span>
            <button
              type="button"
              onClick={() => {
                setValidationError(null);
                onChangeUrlInput('https://suno.com/song/226e9571-0e3b-49fd-9432-3eb2f4d66597');
              }}
              className="font-medium text-amber-700 underline decoration-amber-600/40 underline-offset-4 hover:text-amber-900"
            >
              Điền mẫu bài hát Suno công khai
            </button>
            <button
              type="button"
              onClick={() => {
                setValidationError(null);
                onChangeUrlInput('https://example.com/not-suno');
              }}
              className="font-medium text-slate-600 underline decoration-slate-400/50 underline-offset-4 hover:text-slate-900"
            >
              Điền URL không hợp lệ
            </button>
          </div>
        </form>
      </section>

      {/* Active Probing Progress */}
      {isProbing && (
        <section
          role="status"
          aria-live="polite"
          className="rounded-xl border border-amber-200 bg-amber-50 p-6 space-y-3"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-sm font-semibold text-amber-950">{probeProgress.detail}</span>
            <div className="flex items-center gap-4">
              <span className="text-xs font-semibold text-amber-900 tabular-nums">
                {probeProgress.percent}%
              </span>
              <button
                type="button"
                onClick={handleCancelProbe}
                className="min-h-[36px] rounded-md border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-950 hover:bg-amber-100"
              >
                Hủy kiểm tra
              </button>
            </div>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-amber-200">
            <div
              className="h-full bg-amber-600 transition-all duration-150"
              style={{ width: `${probeProgress.percent}%` }}
            />
          </div>
        </section>
      )}

      {/* Honest CORS / Blocked / Not Found Diagnostic State */}
      {diagnostic && !isProbing && (
        <section
          aria-label="Kết quả kiểm tra quyền truy cập"
          className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-6 w-6 shrink-0 text-amber-700 mt-0.5" />
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-slate-900">{diagnostic.reasonTitle}</h2>
              <p className="text-sm text-slate-700">{diagnostic.reasonDetail}</p>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 p-4 space-y-2 text-xs text-slate-700">
            <p className="font-semibold text-slate-900">
              Điểm cuối đã kiểm tra trực tiếp ({diagnostic.checkedEndpoints.length}):
            </p>
            <ul className="space-y-1 list-disc pl-5">
              {diagnostic.checkedEndpoints.map((ep) => (
                <li key={ep} className="break-all">
                  {ep}
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t border-slate-200 pt-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Hướng dẫn tải chính thức từ Suno &amp; xử lý trên thiết bị
            </h3>
            <ol className="space-y-2 text-sm text-slate-700 list-decimal pl-5">
              <li>
                Mở trực tiếp liên kết bài hát trên trình duyệt tại{' '}
                <a
                  href={urlInput.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-amber-700 underline underline-offset-4 hover:text-amber-900"
                >
                  <span>Suno.com</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                .
              </li>
              <li>
                Chọn biểu tượng menu <strong>...</strong> trên bài hát bạn có quyền sử dụng và chọn{' '}
                <strong>Download → Audio (MP3/WAV)</strong> hoặc <strong>Video</strong>.
              </li>
              <li>
                Chuyển sang mục <strong>Xử lý tệp cục bộ</strong> trong ứng dụng này để chuyển đổi MP3 sang WAV 16-bit, chèn lời TXT, ảnh bìa JPEG và đóng gói tất cả thành tệp <strong>.ZIP</strong>.
              </li>
            </ol>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {diagnostic.canRetry && (
              <button
                type="button"
                onClick={() => void executeProbe(urlInput)}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
              >
                <RotateCw className="h-4 w-4" />
                <span>Thử kiểm tra lại</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenLocalWorkbench}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
            >
              <span>Mở Xử lý tệp cục bộ</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* Loaded & Verified Track Studio */}
      {loadedTrack && !isProbing && (
        <TrackStudioPanel
          track={loadedTrack}
          onUpdateTrackMeta={(patch) =>
            setLoadedTrack((prev) => (prev ? { ...prev, ...patch } : prev))
          }
          onRecordExport={(format) => {
            if (activeHistoryId) {
              onRecordExport(activeHistoryId, format);
            }
          }}
        />
      )}

      {/* Empty State when idle */}
      {!isProbing && !diagnostic && !loadedTrack && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="space-y-1.5">
              <h2 className="text-sm font-bold text-slate-900">1. Kiểm tra liên kết thật</h2>
              <p className="text-xs text-slate-600">
                Hỗ trợ nhận diện URL bài hát (/song), liên kết chia sẻ (/s), đoạn ngắn (/hook) và CDN công khai. Nếu bị chặn CORS, ứng dụng thông báo đúng nguyên nhân thay vì giả lập dữ liệu.
              </p>
            </div>
            <div className="space-y-1.5">
              <h2 className="text-sm font-bold text-slate-900">2. Xử lý âm thanh Web Audio</h2>
              <p className="text-xs text-slate-600">
                Giải mã và chuyển đổi âm thanh sang PCM WAV 16-bit ngay trên thiết bị, tách bạch rõ ràng với bản gốc từ nhà phát hành.
              </p>
            </div>
            <div className="space-y-1.5">
              <h2 className="text-sm font-bold text-slate-900">3. Đóng gói lưu trữ JSZip</h2>
              <p className="text-xs text-slate-600">
                Gộp âm thanh nguồn, WAV chuyển đổi, ảnh bìa JPEG, lời bài hát TXT và tệp metadata.json vào một gói .ZIP hoàn chỉnh.
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
