const VN_TIMEZONE = 'Asia/Ho_Chi_Minh';

export function formatVietnamDateTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return 'Không rõ thời gian';
  }

  const parts = new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';

  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}`;
}

export function formatVietnamNumber(value: number, fractionDigits = 0): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  return new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}

export function formatByteSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return 'Chưa xác định';
  }
  if (bytes < 1024) {
    return `${formatVietnamNumber(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${formatVietnamNumber(bytes / 1024, 1)} KB`;
  }
  return `${formatVietnamNumber(bytes / (1024 * 1024), 2)} MB`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return '00:00';
  }
  const totalSeconds = Math.floor(seconds);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface LyricsDocumentInput {
  title: string;
  creator: string;
  sourceUrl: string;
  lyrics: string;
  exportedAtIso: string;
}

export function formatLyricsTxt(input: LyricsDocumentInput): string {
  const title = input.title.trim() || 'Chưa đặt tên bài hát';
  const creator = input.creator.trim() || 'Không rõ tác giả';
  const source = input.sourceUrl.trim() || 'Tệp cục bộ trên thiết bị';
  const lyricsBody = input.lyrics.trim();

  if (!lyricsBody) {
    throw new Error('Bài hát này chưa có lời bài hát để xuất tệp TXT.');
  }

  return [
    `TÊN BÀI HÁT: ${title}`,
    `TÁC GIẢ / NGHỆ SĨ: ${creator}`,
    `NGUỒN: ${source}`,
    `XUẤT TỪ SUNO DOWNLOADER STUDIO V1 (${formatVietnamDateTime(input.exportedAtIso)})`,
    '------------------------------------------------------------',
    '',
    lyricsBody,
    '',
  ].join('\n');
}
