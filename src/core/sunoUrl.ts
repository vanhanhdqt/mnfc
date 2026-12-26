export type SunoLinkType = 'song' | 'share' | 'hook' | 'cdn' | 'direct_media';

export type SunoUrlErrorCode =
  | 'EMPTY_URL'
  | 'INVALID_SYNTAX'
  | 'UNSUPPORTED_PROTOCOL'
  | 'UNSUPPORTED_HOST'
  | 'MISSING_TRACK_ID';

export interface ParsedSunoUrl {
  valid: true;
  normalizedUrl: string;
  host: string;
  linkType: SunoLinkType;
  linkTypeLabel: string;
  trackId: string;
  canonicalPageUrl: string | null;
  candidateAudioUrls: string[];
  candidateCoverUrls: string[];
  candidateVideoUrls: string[];
}

export interface InvalidSunoUrl {
  valid: false;
  errorCode: SunoUrlErrorCode;
  message: string;
}

export type SunoUrlAnalysis = ParsedSunoUrl | InvalidSunoUrl;

const SUNO_PAGE_HOSTS = new Set(['suno.com', 'www.suno.com', 'app.suno.ai', 'suno.ai']);
const SUNO_CDN_HOSTS = new Set(['cdn1.suno.ai', 'cdn2.suno.ai']);
const UUID_OR_ID_REGEX = /^[a-zA-Z0-9_-]{3,128}$/;
const DIRECT_MEDIA_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a', '.webm', '.mp4'];

export function getLinkTypeLabel(linkType: SunoLinkType): string {
  switch (linkType) {
    case 'song':
      return 'Bài hát Suno (/song)';
    case 'share':
      return 'Liên kết chia sẻ (/s)';
    case 'hook':
      return 'Đoạn ngắn Hook (/hook)';
    case 'cdn':
      return 'Tài nguyên CDN Suno';
    case 'direct_media':
      return 'Tệp media trực tiếp';
  }
}

export function parseSunoUrl(rawInput: string): SunoUrlAnalysis {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      errorCode: 'EMPTY_URL',
      message: 'Vui lòng dán liên kết bài hát Suno hoặc đường dẫn tệp âm thanh trước khi phân tích.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      errorCode: 'INVALID_SYNTAX',
      message: 'Định dạng liên kết không hợp lệ. Liên kết phải bắt đầu bằng https:// (ví dụ: https://suno.com/song/...).',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      errorCode: 'UNSUPPORTED_PROTOCOL',
      message: 'Chỉ hỗ trợ giao thức HTTP hoặc HTTPS an toàn.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname.split('/').filter(Boolean);

  if (SUNO_CDN_HOSTS.has(host)) {
    const fileSegment = segments[segments.length - 1] ?? '';
    const cleanedId = fileSegment
      .replace(/^video_/, '')
      .replace(/\.(mp3|wav|mp4|jpeg|jpg|png|webp)$/i, '');
    if (!cleanedId || !UUID_OR_ID_REGEX.test(cleanedId)) {
      return {
        valid: false,
        errorCode: 'MISSING_TRACK_ID',
        message: 'Không tìm thấy mã bài hát hợp lệ trong đường dẫn CDN Suno.',
      };
    }

    const normalizedUrl = parsed.toString();
    const isVideo = fileSegment.toLowerCase().endsWith('.mp4');
    return {
      valid: true,
      normalizedUrl,
      host,
      linkType: 'cdn',
      linkTypeLabel: getLinkTypeLabel('cdn'),
      trackId: cleanedId,
      canonicalPageUrl: `https://suno.com/song/${cleanedId}`,
      candidateAudioUrls: isVideo
        ? [`https://cdn1.suno.ai/${cleanedId}.mp3`]
        : [normalizedUrl, `https://cdn1.suno.ai/${cleanedId}.mp3`],
      candidateCoverUrls: [`https://cdn2.suno.ai/image_${cleanedId}.jpeg`],
      candidateVideoUrls: isVideo
        ? [normalizedUrl]
        : [`https://cdn1.suno.ai/video_${cleanedId}.mp4`],
    };
  }

  if (SUNO_PAGE_HOSTS.has(host)) {
    const prefix = segments[0]?.toLowerCase();
    const idSegment = segments[1] ?? '';

    if (prefix === 'song' || prefix === 's' || prefix === 'hook') {
      if (!idSegment || !UUID_OR_ID_REGEX.test(idSegment)) {
        return {
          valid: false,
          errorCode: 'MISSING_TRACK_ID',
          message: `Liên kết /${prefix} thiếu mã nhận diện bài hát hợp lệ.`,
        };
      }

      const linkType: SunoLinkType = prefix === 'song' ? 'song' : prefix === 's' ? 'share' : 'hook';
      const normalizedUrl = `https://${host}/${prefix}/${idSegment}`;

      return {
        valid: true,
        normalizedUrl,
        host,
        linkType,
        linkTypeLabel: getLinkTypeLabel(linkType),
        trackId: idSegment,
        canonicalPageUrl: normalizedUrl,
        candidateAudioUrls:
          linkType === 'song' ? [`https://cdn1.suno.ai/${idSegment}.mp3`] : [],
        candidateCoverUrls:
          linkType === 'song' ? [`https://cdn2.suno.ai/image_${idSegment}.jpeg`] : [],
        candidateVideoUrls:
          linkType === 'song' ? [`https://cdn1.suno.ai/video_${idSegment}.mp4`] : [],
      };
    }

    return {
      valid: false,
      errorCode: 'MISSING_TRACK_ID',
      message: 'Liên kết Suno phải thuộc dạng /song/<id>, /s/<id> hoặc /hook/<id>.',
    };
  }

  const lowerPath = parsed.pathname.toLowerCase();
  const isDirectMedia = DIRECT_MEDIA_EXTENSIONS.some((ext) => lowerPath.endsWith(ext));
  if (isDirectMedia) {
    const fileSegment = segments[segments.length - 1] ?? 'media';
    const trackId = fileSegment.replace(/\.[a-z0-9]+$/i, '') || 'direct-media';
    const isVideo = lowerPath.endsWith('.mp4');
    return {
      valid: true,
      normalizedUrl: parsed.toString(),
      host,
      linkType: 'direct_media',
      linkTypeLabel: getLinkTypeLabel('direct_media'),
      trackId,
      canonicalPageUrl: null,
      candidateAudioUrls: isVideo ? [] : [parsed.toString()],
      candidateCoverUrls: [],
      candidateVideoUrls: isVideo ? [parsed.toString()] : [],
    };
  }

  return {
    valid: false,
    errorCode: 'UNSUPPORTED_HOST',
    message: `Tên miền "${host}" không phải liên kết Suno hợp lệ (suno.com, app.suno.ai, cdn1.suno.ai) hoặc tệp media trực tiếp (.mp3, .wav, .mp4).`,
  };
}
