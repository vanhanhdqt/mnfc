export interface ParsedSunoClipMetadata {
  id: string;
  title: string;
  creator: string;
  styleTags: string;
  lyrics: string;
  durationSeconds: number | null;
  createdAtIso: string;
  isPublic: boolean;
  isAudioForbidden: boolean;
  audioCandidates: { url: string; contentType: string; extension: string }[];
  coverUrl: string | null;
  videoUrl: string | null;
}

function isUsableMediaUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('https://')) return false;
  if (trimmed.includes('/api/forbidden')) return false;
  return true;
}

function inferExtensionFromCandidate(url: string, contentType: string): string {
  const ct = contentType.toLowerCase();
  if (ct.includes('mp3') || ct.includes('mpeg')) return 'mp3';
  if (ct.includes('m4a') || ct.includes('mp4') || ct.includes('aac') || ct.includes('opus')) {
    return 'm4a';
  }
  if (ct.includes('wav')) return 'wav';
  if (ct.includes('ogg')) return 'ogg';

  const match = url.toLowerCase().match(/\.([a-z0-9]+)(?:\?|#|$)/);
  return match ? match[1] : 'mp3';
}

export function parseSunoClipPayload(payload: unknown): ParsedSunoClipMetadata {
  if (typeof payload !== 'object' || payload === null) {
    throw new Error('Phản hồi dữ liệu bài hát Suno không hợp lệ.');
  }

  const data = payload as Record<string, unknown>;
  const id = typeof data.id === 'string' ? data.id : '';
  if (!id) {
    throw new Error('Dữ liệu bài hát thiếu mã nhận diện.');
  }

  const rawTitle = typeof data.title === 'string' ? data.title.trim() : '';
  const title = rawTitle || `Bài hát Suno (${id.slice(0, 8)})`;

  const displayName = typeof data.display_name === 'string' ? data.display_name.trim() : '';
  const handle = typeof data.handle === 'string' ? data.handle.trim() : '';
  let creator = 'Suno Creator';
  if (displayName && handle) {
    creator = `${displayName} (@${handle.replace(/^@/, '')})`;
  } else if (displayName) {
    creator = displayName;
  } else if (handle) {
    creator = `@${handle.replace(/^@/, '')}`;
  }

  const meta =
    typeof data.metadata === 'object' && data.metadata !== null
      ? (data.metadata as Record<string, unknown>)
      : {};

  const styleTags = typeof meta.tags === 'string' ? meta.tags.trim() : '';
  const lyrics = typeof meta.prompt === 'string' ? meta.prompt.trim() : '';
  const durationSeconds =
    typeof meta.duration === 'number' && Number.isFinite(meta.duration) && meta.duration > 0
      ? meta.duration
      : null;

  const createdAtIso =
    typeof data.created_at === 'string' && !Number.isNaN(Date.parse(data.created_at))
      ? data.created_at
      : new Date().toISOString();

  const isPublic = data.is_public !== false;
  const isAudioForbidden =
    typeof data.audio_url === 'string' && data.audio_url.includes('/api/forbidden');

  const audioCandidates: { url: string; contentType: string; extension: string }[] = [];
  const seenUrls = new Set<string>();

  if (isUsableMediaUrl(data.audio_url)) {
    const ext = inferExtensionFromCandidate(data.audio_url, 'audio/mpeg');
    seenUrls.add(data.audio_url);
    audioCandidates.push({
      url: data.audio_url,
      contentType: ext === 'm4a' ? 'audio/mp4' : 'audio/mpeg',
      extension: ext,
    });
  }

  if (Array.isArray(data.media_urls)) {
    for (const item of data.media_urls) {
      if (typeof item !== 'object' || item === null) continue;
      const entry = item as Record<string, unknown>;
      if (!isUsableMediaUrl(entry.url) || seenUrls.has(entry.url)) continue;
      // Skip Suno progressive encrypted streams (encoding: "1.0.0") when standalone audio is forbidden
      if (typeof entry.encoding === 'string' && entry.encoding.length > 0 && isAudioForbidden) {
        continue;
      }
      const ct = typeof entry.content_type === 'string' ? entry.content_type : 'audio/mp4';
      const ext = inferExtensionFromCandidate(entry.url, ct);
      seenUrls.add(entry.url);
      audioCandidates.push({
        url: entry.url,
        contentType: ct,
        extension: ext,
      });
    }
  }

  const coverUrl = isUsableMediaUrl(data.image_large_url)
    ? data.image_large_url
    : isUsableMediaUrl(data.image_url)
      ? data.image_url
      : null;

  const videoUrl = isUsableMediaUrl(data.video_url) ? data.video_url : null;

  return {
    id,
    title,
    creator,
    styleTags,
    lyrics,
    durationSeconds,
    createdAtIso,
    isPublic,
    isAudioForbidden,
    audioCandidates,
    coverUrl,
    videoUrl,
  };
}
