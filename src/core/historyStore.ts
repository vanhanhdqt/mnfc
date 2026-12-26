import { SunoLinkType } from './sunoUrl';

export type HistoryRecordStatus =
  | 'ready'
  | 'blocked_cors'
  | 'not_found'
  | 'error'
  | 'local_studio';

export type ExportFormatId =
  | 'mp3'
  | 'wav'
  | 'original'
  | 'mp4'
  | 'jpeg'
  | 'txt'
  | 'zip';

export interface HistoryRecord {
  id: string;
  analyzedAt: string;
  sourceUrl: string;
  linkType: SunoLinkType | 'local';
  title: string;
  creator: string;
  status: HistoryRecordStatus;
  statusDetail: string;
  exportedFormats: ExportFormatId[];
  audioBytes: number | null;
}

export type HistoryFilterStatus = 'all' | 'ready' | 'failed' | 'local';

const MAX_HISTORY_RECORDS = 100;

export function getStatusLabel(status: HistoryRecordStatus): string {
  switch (status) {
    case 'ready':
      return 'Truy cập được';
    case 'blocked_cors':
      return 'Bị chặn CORS / Quyền truy cập';
    case 'not_found':
      return 'Không tìm thấy nguồn';
    case 'error':
      return 'Lỗi kết nối';
    case 'local_studio':
      return 'Xử lý cục bộ';
  }
}

export function upsertHistoryRecord(
  records: readonly HistoryRecord[],
  incoming: HistoryRecord,
): HistoryRecord[] {
  const filtered = records.filter(
    (item) =>
      item.id !== incoming.id &&
      !(item.sourceUrl === incoming.sourceUrl && item.linkType !== 'local'),
  );
  return [incoming, ...filtered].slice(0, MAX_HISTORY_RECORDS);
}

export function appendExportedFormat(
  records: readonly HistoryRecord[],
  recordId: string,
  format: ExportFormatId,
): HistoryRecord[] {
  return records.map((item) => {
    if (item.id !== recordId) {
      return item;
    }
    if (item.exportedFormats.includes(format)) {
      return item;
    }
    return {
      ...item,
      exportedFormats: [...item.exportedFormats, format],
    };
  });
}

export function removeHistoryRecord(
  records: readonly HistoryRecord[],
  recordId: string,
): HistoryRecord[] {
  return records.filter((item) => item.id !== recordId);
}

export function filterHistoryRecords(
  records: readonly HistoryRecord[],
  query: string,
  statusFilter: HistoryFilterStatus,
): HistoryRecord[] {
  const normalizedQuery = query.trim().toLowerCase();

  return records.filter((record) => {
    if (statusFilter === 'ready' && record.status !== 'ready') {
      return false;
    }
    if (
      statusFilter === 'failed' &&
      record.status !== 'blocked_cors' &&
      record.status !== 'not_found' &&
      record.status !== 'error'
    ) {
      return false;
    }
    if (statusFilter === 'local' && record.status !== 'local_studio') {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    return (
      record.title.toLowerCase().includes(normalizedQuery) ||
      record.creator.toLowerCase().includes(normalizedQuery) ||
      record.sourceUrl.toLowerCase().includes(normalizedQuery) ||
      record.statusDetail.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function parseImportedHistoryJson(rawJson: string): HistoryRecord[] {
  const parsed: unknown = JSON.parse(rawJson);
  if (!Array.isArray(parsed)) {
    throw new Error('Tệp sao lưu lịch sử phải là một mảng JSON hợp lệ.');
  }

  const validStatuses = new Set<HistoryRecordStatus>([
    'ready',
    'blocked_cors',
    'not_found',
    'error',
    'local_studio',
  ]);

  const sanitized: HistoryRecord[] = [];
  for (const item of parsed) {
    if (typeof item !== 'object' || item === null) {
      continue;
    }
    const row = item as Record<string, unknown>;
    if (
      typeof row.id === 'string' &&
      typeof row.analyzedAt === 'string' &&
      typeof row.sourceUrl === 'string' &&
      typeof row.title === 'string' &&
      typeof row.status === 'string' &&
      validStatuses.has(row.status as HistoryRecordStatus)
    ) {
      sanitized.push({
        id: row.id,
        analyzedAt: row.analyzedAt,
        sourceUrl: row.sourceUrl,
        linkType:
          typeof row.linkType === 'string'
            ? (row.linkType as HistoryRecord['linkType'])
            : 'song',
        title: row.title,
        creator: typeof row.creator === 'string' ? row.creator : 'Không rõ',
        status: row.status as HistoryRecordStatus,
        statusDetail: typeof row.statusDetail === 'string' ? row.statusDetail : '',
        exportedFormats: Array.isArray(row.exportedFormats)
          ? (row.exportedFormats.filter((f) => typeof f === 'string') as ExportFormatId[])
          : [],
        audioBytes: typeof row.audioBytes === 'number' ? row.audioBytes : null,
      });
    }
  }

  return sanitized.slice(0, MAX_HISTORY_RECORDS);
}
