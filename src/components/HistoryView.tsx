import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  HardDrive,
  RotateCw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatByteSize, formatVietnamDateTime } from '../core/formatters';
import {
  filterHistoryRecords,
  getStatusLabel,
  parseImportedHistoryJson,
  type HistoryFilterStatus,
  type HistoryRecord,
} from '../core/historyStore';
import { triggerBlobDownload } from '../engines/zipExporter';

interface HistoryViewProps {
  records: HistoryRecord[];
  onRetryUrl: (url: string) => void;
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
  onImportRecords: (records: HistoryRecord[]) => void;
}

const FILTER_OPTIONS: { id: HistoryFilterStatus; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'ready', label: 'Truy cập được' },
  { id: 'failed', label: 'Bị chặn / Lỗi' },
  { id: 'local', label: 'Cục bộ' },
];

export const HistoryView: React.FC<HistoryViewProps> = ({
  records,
  onRetryUrl,
  onDeleteRecord,
  onClearAll,
  onImportRecords,
}) => {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<HistoryFilterStatus>('all');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const filtered = useMemo(
    () => filterHistoryRecords(records, query, statusFilter),
    [records, query, statusFilter],
  );

  const handleExportJson = () => {
    const payload = JSON.stringify(records, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    triggerBlobDownload(blob, 'suno-studio-lich-su.json');
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    setImportFeedback(null);
    try {
      const text = await file.text();
      const parsed = parseImportedHistoryJson(text);
      onImportRecords(parsed);
      setImportFeedback({
        type: 'success',
        message: `Đã khôi phục ${parsed.length} mục lịch sử từ tệp sao lưu.`,
      });
    } catch (err) {
      setImportFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Không thể đọc tệp sao lưu JSON lịch sử.',
      });
    }
  };

  const renderStatusBadge = (record: HistoryRecord) => {
    const label = getStatusLabel(record.status);
    if (record.status === 'ready') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{label}</span>
        </span>
      );
    }
    if (record.status === 'local_studio') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <HardDrive className="h-3.5 w-3.5 shrink-0" />
          <span>{label}</span>
        </span>
      );
    }
    if (record.status === 'blocked_cors') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          <span>{label}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Lịch sử kiểm tra &amp; tải trên thiết bị
            </h1>
            <p className="text-sm text-slate-600">
              Dữ liệu được lưu cục bộ trong trình duyệt của bạn, có thể sao lưu hoặc xóa bất cứ lúc nào.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={records.length === 0}
              onClick={handleExportJson}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Xuất sao lưu JSON</span>
            </button>

            <label className="min-h-[40px] inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50">
              <Upload className="h-3.5 w-3.5" />
              <span>Nhập JSON</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleImportJson(e.target.files?.[0])}
                className="sr-only"
              />
            </label>

            {records.length > 0 && !confirmClearAll && (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-800 hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Xóa tất cả</span>
              </button>
            )}

            {confirmClearAll && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClearAll(false);
                  }}
                  className="min-h-[40px] rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Xác nhận xóa hết
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
              </div>
            )}
          </div>
        </div>

        {importFeedback && (
          <div
            role={importFeedback.type === 'error' ? 'alert' : 'status'}
            className={`rounded-lg border px-4 py-3 text-sm ${
              importFeedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            {importFeedback.message}
          </div>
        )}

        {/* Search and Segmented Status Filter */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Tìm kiếm trong lịch sử"
              placeholder="Tìm theo tên bài hát, đường dẫn, trạng thái..."
              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
            />
          </div>

          <div
            role="group"
            aria-label="Lọc lịch sử theo trạng thái"
            className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = statusFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-white text-slate-900 font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Empty State */}
        {filtered.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-6 py-12 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-900">
              {records.length === 0
                ? 'Chưa có lịch sử kiểm tra hoặc xuất tệp nào'
                : 'Không tìm thấy bản ghi khớp với bộ lọc hiện tại'}
            </p>
            <p className="text-xs text-slate-600">
              {records.length === 0
                ? 'Hãy thử phân tích một liên kết Suno hoặc tạo bản âm thanh trong mục Xử lý tệp cục bộ.'
                : 'Thử xóa từ khóa tìm kiếm hoặc chọn bộ lọc Tất cả.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full table-fixed border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="w-[132px] px-3.5 py-3">Thời gian</th>
                    <th className="px-3.5 py-3">Bài hát &amp; Nguồn</th>
                    <th className="w-[210px] px-3.5 py-3">Trạng thái</th>
                    <th className="w-[110px] px-3.5 py-3">Đã xuất</th>
                    <th className="w-[100px] px-3.5 py-3 text-right">Dung lượng</th>
                    <th className="w-[140px] px-3.5 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {filtered.map((record) => (
                    <tr key={record.id} className="hover:bg-slate-50/80">
                      <td className="px-3.5 py-3.5 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatVietnamDateTime(record.analyzedAt)}
                      </td>
                      <td className="px-3.5 py-3.5">
                        <div className="font-semibold text-slate-900 truncate">{record.title}</div>
                        <div className="text-xs text-slate-500 truncate">{record.sourceUrl}</div>
                      </td>
                      <td className="px-3.5 py-3.5">
                        <div className="truncate">{renderStatusBadge(record)}</div>
                        <div className="text-xs text-slate-500 mt-0.5 truncate">
                          {record.statusDetail}
                        </div>
                      </td>
                      <td className="px-3.5 py-3.5 text-xs text-slate-700 truncate">
                        {record.exportedFormats.length > 0
                          ? record.exportedFormats.map((f) => f.toUpperCase()).join(' · ')
                          : 'Chưa xuất'}
                      </td>
                      <td className="px-3.5 py-3.5 text-right text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {formatByteSize(record.audioBytes)}
                      </td>
                      <td className="px-3.5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {record.linkType !== 'local' && (
                            <button
                              type="button"
                              onClick={() => onRetryUrl(record.sourceUrl)}
                              aria-label={`Kiểm tra lại ${record.title}`}
                              className="inline-flex h-9 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                            >
                              <RotateCw className="h-3.5 w-3.5" />
                              <span>Thử lại</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(record.id)}
                            aria-label={`Xóa ${record.title}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
              {filtered.map((record) => (
                <div key={record.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {record.title}
                      </div>
                      <div className="text-xs text-slate-500 truncate">{record.sourceUrl}</div>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums shrink-0">
                      {formatVietnamDateTime(record.analyzedAt)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    {renderStatusBadge(record)}
                    <span className="text-slate-600 tabular-nums">
                      {formatByteSize(record.audioBytes)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-xs text-slate-600">
                      {record.exportedFormats.length > 0
                        ? `Đã xuất: ${record.exportedFormats.map((f) => f.toUpperCase()).join(' · ')}`
                        : 'Chưa xuất tệp'}
                    </span>
                    <div className="flex items-center gap-2">
                      {record.linkType !== 'local' && (
                        <button
                          type="button"
                          onClick={() => onRetryUrl(record.sourceUrl)}
                          aria-label={`Kiểm tra lại ${record.title}`}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800"
                        >
                          <RotateCw className="h-3.5 w-3.5" />
                          <span>Thử lại</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteRecord(record.id)}
                        aria-label={`Xóa ${record.title}`}
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
