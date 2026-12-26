import { parseSunoClipPayload } from '../core/sunoClipParser';
import type { ParsedSunoUrl } from '../core/sunoUrl';
import { decodeAudioMetadata } from './mediaProcessor';
import type { ProbeResult, StudioTrackSession } from './types';

function extensionFromMime(mime: string, fallbackUrl: string): string {
  const cleanMime = mime.split(';')[0].trim().toLowerCase();
  if (cleanMime === 'audio/mpeg' || cleanMime === 'audio/mp3') return 'mp3';
  if (cleanMime === 'audio/wav' || cleanMime === 'audio/x-wav') return 'wav';
  if (cleanMime === 'audio/ogg') return 'ogg';
  if (cleanMime === 'audio/mp4' || cleanMime === 'audio/aac' || cleanMime === 'audio/x-m4a') {
    return 'm4a';
  }
  if (cleanMime === 'video/mp4') return 'mp4';

  const urlMatch = fallbackUrl.toLowerCase().match(/\.([a-z0-9]+)(?:\?|#|$)/);
  return urlMatch ? urlMatch[1] : 'mp3';
}

export async function fetchWithProgress(
  url: string,
  signal: AbortSignal,
  onProgress?: (percent: number, detail: string) => void,
  label = 'Đang tải dữ liệu thật từ nguồn',
): Promise<{ blob: Blob; contentType: string }> {
  const response = await fetch(url, {
    method: 'GET',
    mode: 'cors',
    credentials: 'omit',
    signal,
  });

  if (!response.ok) {
    const err = new Error(`HTTP ${response.status}`);
    (err as Error & { httpStatus?: number }).httpStatus = response.status;
    throw err;
  }

  const contentType = response.headers.get('content-type') || '';
  const totalBytesHeader = response.headers.get('content-length');
  const totalBytes = totalBytesHeader ? Number(totalBytesHeader) : 0;

  if (!response.body) {
    const blob = await response.blob();
    return { blob, contentType };
  }

  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
      loaded += value.byteLength;
      if (totalBytes > 0) {
        const pct = Math.min(95, Math.round((loaded / totalBytes) * 90) + 5);
        onProgress?.(pct, `${label} (${pct}%)...`);
      }
    }
  }

  return {
    blob: new Blob(chunks, { type: contentType || 'application/octet-stream' }),
    contentType,
  };
}

async function probeMediaStream(
  url: string,
  signal: AbortSignal,
): Promise<{ available: boolean; sizeBytes: number | null }> {
  try {
    const headRes = await fetch(url, {
      method: 'HEAD',
      mode: 'cors',
      credentials: 'omit',
      signal,
    });
    if (headRes.ok) {
      const len = headRes.headers.get('content-length');
      const sizeBytes = len && Number.isFinite(Number(len)) && Number(len) > 0 ? Number(len) : null;
      return { available: true, sizeBytes };
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
  }

  // Fallback for CDNs that block HEAD or omit Content-Length on HEAD
  try {
    const rangeRes = await fetch(url, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      headers: { Range: 'bytes=0-0' },
      signal,
    });
    if (rangeRes.ok || rangeRes.status === 206) {
      const contentRange = rangeRes.headers.get('content-range');
      const rangeTotalMatch = contentRange?.match(/\/(\d+)$/);
      if (rangeTotalMatch) {
        return { available: true, sizeBytes: Number(rangeTotalMatch[1]) };
      }
      const len = rangeRes.headers.get('content-length');
      const sizeBytes = len && Number.isFinite(Number(len)) && Number(len) > 0 ? Number(len) : null;
      return { available: true, sizeBytes };
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
  }

  return { available: false, sizeBytes: null };
}

/**
 * Fetches public Suno song metadata and CORS-enabled CDN assets directly from the browser
 * via Suno's official public clip endpoint (no cookies, no auth bypass, no proxies).
 */
export async function probeSunoResource(
  parsed: ParsedSunoUrl,
  signal: AbortSignal,
  onProgress?: (percent: number, detail: string) => void,
): Promise<ProbeResult> {
  const checkedEndpoints: string[] = [];

  if (parsed.linkType === 'direct_media') {
    const primaryUrl = parsed.candidateAudioUrls[0] || parsed.candidateVideoUrls[0] || parsed.normalizedUrl;
    checkedEndpoints.push(primaryUrl);

    try {
      onProgress?.(15, `Đang kết nối trực tiếp tới ${parsed.host}...`);
      const { blob, contentType } = await fetchWithProgress(primaryUrl, signal, onProgress);

      const isVideo = contentType.startsWith('video/') || primaryUrl.toLowerCase().endsWith('.mp4');
      if (isVideo) {
        return {
          ok: true,
          checkedEndpoints,
          track: {
            id: `${parsed.trackId}-${Date.now()}`,
            sourceKind: 'remote_url',
            sourceUrl: parsed.normalizedUrl,
            linkType: parsed.linkType,
            title: `Video (${parsed.trackId})`,
            creator: parsed.host,
            lyrics: '',
            createdAtIso: new Date().toISOString(),
            audioBlob: null,
            audioFileName: null,
            audioMimeType: null,
            audioExtension: null,
            originalAudioBlob: null,
            originalAudioExtension: null,
            audioMeta: null,
            coverBlob: null,
            coverPreviewUrl: null,
            videoBlob: blob,
            videoFileName: `${parsed.trackId}.mp4`,
            videoUrl: primaryUrl,
            videoSizeBytes: blob.size,
          },
        };
      }

      onProgress?.(92, 'Đang phân tích thông số âm thanh thực tế...');
      const audioMeta = await decodeAudioMetadata(blob).catch(() => null);
      const ext = extensionFromMime(contentType, primaryUrl);
      onProgress?.(100, 'Đã kiểm chứng nguồn âm thanh công khai.');

      return {
        ok: true,
        checkedEndpoints,
        track: {
          id: `${parsed.trackId}-${Date.now()}`,
          sourceKind: 'remote_url',
          sourceUrl: parsed.normalizedUrl,
          linkType: parsed.linkType,
          title: `Bản nhạc (${parsed.trackId})`,
          creator: parsed.host,
          lyrics: '',
          createdAtIso: new Date().toISOString(),
          audioBlob: blob,
          audioFileName: `${parsed.trackId}.${ext}`,
          audioMimeType: contentType || 'audio/mpeg',
          audioExtension: ext,
          originalAudioBlob: null,
          originalAudioExtension: null,
          audioMeta,
          coverBlob: null,
          coverPreviewUrl: null,
          videoBlob: null,
          videoFileName: null,
        },
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return {
          ok: false,
          status: 'error',
          httpStatus: null,
          reasonTitle: 'Đã hủy hoặc quá thời gian kiểm tra',
          reasonDetail: 'Phiên kiểm tra kết nối đã bị dừng hoặc máy chủ phản hồi quá chậm.',
          checkedEndpoints,
          canRetry: true,
        };
      }
      const httpStatus = (err as Error & { httpStatus?: number }).httpStatus ?? null;
      return {
        ok: false,
        status: httpStatus === 404 ? 'not_found' : httpStatus ? 'error' : 'blocked_cors',
        httpStatus,
        reasonTitle:
          httpStatus === 404
            ? 'Không tìm thấy tài nguyên (HTTP 404)'
            : httpStatus
              ? `Máy chủ từ chối truy cập (HTTP ${httpStatus})`
              : 'Trình duyệt bị chặn bởi chính sách CORS hoặc mạng',
        reasonDetail:
          'Máy chủ chứa tệp media không cấp phép đọc dữ liệu trực tiếp từ trình duyệt ngoài (thiếu header Access-Control-Allow-Origin).',
        checkedEndpoints,
        canRetry: true,
      };
    }
  }

  // Resolve share short links (/s/<id>) to their canonical /song/<uuid> via strictly-scoped resolver
  let effectiveTrackId = parsed.trackId;
  let effectiveCanonicalUrl = parsed.canonicalPageUrl ?? parsed.normalizedUrl;

  if (parsed.linkType === 'share') {
    const resolverUrl = `/api/suno/resolve-share?type=s&id=${encodeURIComponent(parsed.trackId)}`;
    checkedEndpoints.push(parsed.normalizedUrl);
    onProgress?.(12, 'Đang giải mã liên kết rút gọn /s sang mã bài hát...');

    try {
      const resolveResp = await fetch(resolverUrl, { signal });
      if (!resolveResp.ok) {
        const errBody = (await resolveResp.json().catch(() => null)) as { error?: string } | null;
        return {
          ok: false,
          status: resolveResp.status === 404 ? 'not_found' : 'blocked_cors',
          httpStatus: resolveResp.status,
          reasonTitle:
            resolveResp.status === 404
              ? 'Liên kết rút gọn không tồn tại hoặc đã hết hạn'
              : 'Không thể tự động giải mã liên kết rút gọn /s',
          reasonDetail:
            errBody?.error ||
            'Hãy mở liên kết rút gọn này trên trình duyệt, sao chép URL dạng https://suno.com/song/<mã-bài-hát> rồi dán lại vào đây.',
          checkedEndpoints,
          canRetry: true,
        };
      }

      const resolved = (await resolveResp.json()) as { songId?: string; canonicalUrl?: string };
      if (!resolved.songId) {
        return {
          ok: false,
          status: 'not_found',
          httpStatus: 404,
          reasonTitle: 'Không tìm thấy mã bài hát từ liên kết rút gọn',
          reasonDetail: 'Liên kết /s không trỏ tới một bài hát Suno hợp lệ.',
          checkedEndpoints,
          canRetry: false,
        };
      }

      effectiveTrackId = resolved.songId;
      effectiveCanonicalUrl = resolved.canonicalUrl ?? `https://suno.com/song/${resolved.songId}`;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return {
          ok: false,
          status: 'error',
          httpStatus: null,
          reasonTitle: 'Đã hủy hoặc quá thời gian kiểm tra',
          reasonDetail: 'Phiên kiểm tra kết nối đã bị dừng.',
          checkedEndpoints,
          canRetry: true,
        };
      }
      return {
        ok: false,
        status: 'blocked_cors',
        httpStatus: null,
        reasonTitle: 'Liên kết rút gọn /s cần mở để lấy đường dẫn bài hát đầy đủ',
        reasonDetail:
          'Không thể kết nối bộ giải mã liên kết rút gọn. Hãy mở liên kết này trên trình duyệt và sao chép URL dạng https://suno.com/song/<mã-bài-hát>.',
        checkedEndpoints,
        canRetry: true,
      };
    }
  }

  async function fetchClipResponse(trackId: string): Promise<Response> {
    const localMetadataUrl = `/api/suno/clip/${encodeURIComponent(trackId)}`;
    try {
      const localResp = await fetch(localMetadataUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
      });
      const ct = localResp.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        return localResp;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
    }

    const directClipUrl = `https://studio-api.prod.suno.com/api/clip/${encodeURIComponent(trackId)}`;
    return fetch(directClipUrl, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      signal,
    });
  }

  // For song, resolved share, cdn, hook: query Suno's public clip metadata
  let clipApiUrl = `https://studio-api.prod.suno.com/api/clip/${encodeURIComponent(effectiveTrackId)}`;
  checkedEndpoints.push(clipApiUrl);
  onProgress?.(22, 'Đang lấy metadata bài hát công khai từ Suno API...');

  try {
    let apiResp = await fetchClipResponse(effectiveTrackId);

    if (apiResp.status === 404 && parsed.linkType === 'hook') {
      const hookResolverUrl = `/api/suno/resolve-share?type=hook&id=${encodeURIComponent(parsed.trackId)}`;
      const hookResolveResp = await fetch(hookResolverUrl, { signal }).catch(() => null);
      if (hookResolveResp?.ok) {
        const resolvedHook = (await hookResolveResp.json().catch(() => null)) as {
          songId?: string;
          canonicalUrl?: string;
        } | null;
        if (resolvedHook?.songId) {
          effectiveTrackId = resolvedHook.songId;
          effectiveCanonicalUrl =
            resolvedHook.canonicalUrl ?? `https://suno.com/song/${resolvedHook.songId}`;
          clipApiUrl = `https://studio-api.prod.suno.com/api/clip/${encodeURIComponent(effectiveTrackId)}`;
          checkedEndpoints.push(clipApiUrl);
          apiResp = await fetchClipResponse(effectiveTrackId);
        }
      }
    }

    if (apiResp.status === 404) {
      return {
        ok: false,
        status: 'not_found',
        httpStatus: 404,
        reasonTitle: 'Không tìm thấy bài hát Suno (HTTP 404)',
        reasonDetail:
          'Mã bài hát không tồn tại, đã bị xóa hoặc đang ở chế độ riêng tư.',
        checkedEndpoints,
        canRetry: true,
      };
    }

    if (!apiResp.ok) {
      return {
        ok: false,
        status: 'blocked_cors',
        httpStatus: apiResp.status,
        reasonTitle: `Suno từ chối truy cập bài hát (HTTP ${apiResp.status})`,
        reasonDetail:
          'Bài hát có thể đang ở chế độ riêng tư hoặc bị giới hạn quyền truy cập công khai.',
        checkedEndpoints,
        canRetry: true,
      };
    }

    const rawJson: unknown = await apiResp.json();
    const clip = parseSunoClipPayload(rawJson);

    onProgress?.(35, `Đã nhận thông tin "${clip.title}". Đang kiểm tra tệp media công khai...`);

    let audioBlob: Blob | null = null;
    let audioMimeType: string | null = null;
    let audioExtension: string | null = null;
    let audioSourceKind: 'direct' | 'video_demux' | null = null;
    let audioMeta = null;

    for (const candidate of clip.audioCandidates) {
      checkedEndpoints.push(candidate.url);
      try {
        const fetched = await fetchWithProgress(
          candidate.url,
          signal,
          (pct, detail) => onProgress?.(Math.min(82, Math.round(35 + pct * 0.45)), detail),
          'Đang tải luồng âm thanh Suno',
        );
        const decodedMeta = await decodeAudioMetadata(fetched.blob).catch(() => null);
        if (decodedMeta) {
          audioBlob = fetched.blob;
          audioMimeType = fetched.contentType || candidate.contentType;
          audioExtension = extensionFromMime(audioMimeType, candidate.url);
          audioSourceKind = 'direct';
          audioMeta = decodedMeta;
          break;
        }
      } catch {
        // Try next candidate if available
      }
    }

    let coverBlob: Blob | null = null;
    let coverPreviewUrl: string | null = null;
    if (clip.coverUrl) {
      checkedEndpoints.push(clip.coverUrl);
      onProgress?.(45, 'Đang tải ảnh bìa bài hát...');
      try {
        const coverResp = await fetch(clip.coverUrl, {
          mode: 'cors',
          credentials: 'omit',
          signal,
        });
        if (coverResp.ok) {
          coverBlob = await coverResp.blob();
          coverPreviewUrl = URL.createObjectURL(coverBlob);
        }
      } catch {
        coverBlob = null;
      }
    }

    let videoBlob: Blob | null = null;
    let videoSizeBytes: number | null = null;
    let verifiedVideoUrl: string | null = null;
    if (clip.videoUrl) {
      checkedEndpoints.push(clip.videoUrl);
      onProgress?.(55, 'Đang kiểm tra luồng video MP4...');
      const videoProbe = await probeMediaStream(clip.videoUrl, signal);
      if (videoProbe.available) {
        verifiedVideoUrl = clip.videoUrl;
        videoSizeBytes = videoProbe.sizeBytes;

        // When standalone audio is locked (/api/forbidden) and MP4 is reasonably sized (<= 80 MB),
        // fetch the public MP4 and decode its embedded AAC track via Web Audio API for preview & WAV export.
        if (!audioBlob && (videoProbe.sizeBytes === null || videoProbe.sizeBytes <= 80 * 1024 * 1024)) {
          try {
            onProgress?.(60, 'Âm thanh rời bị khóa — đang tải Video MP4 để tách âm thanh...');
            const fetchedVideo = await fetchWithProgress(
              clip.videoUrl,
              signal,
              (pct, detail) => onProgress?.(Math.min(90, Math.round(60 + pct * 0.3)), detail),
              'Đang tải Video MP4 để giải mã âm thanh',
            );
            videoBlob = fetchedVideo.blob;
            videoSizeBytes = fetchedVideo.blob.size;

            onProgress?.(93, 'Đang giải mã luồng âm thanh từ Video MP4...');
            const decodedFromVideo = await decodeAudioMetadata(videoBlob).catch(() => null);
            if (decodedFromVideo) {
              audioMeta = decodedFromVideo;
              audioSourceKind = 'video_demux';
            }
          } catch (err) {
            if (err instanceof DOMException && err.name === 'AbortError') {
              throw err;
            }
            videoBlob = null;
          }
        }
      }
    }

    let audioAccessNote: string | null = null;
    if (!audioBlob) {
      if (audioSourceKind === 'video_demux' && videoBlob) {
        audioAccessNote =
          'Suno đã khóa luồng âm thanh rời (/api/forbidden). Ứng dụng đã tự động tách và giải mã luồng âm thanh từ tệp Video MP4 công khai để bạn nghe thử và xuất WAV 16-bit trên trình duyệt.';
      } else if (clip.isAudioForbidden) {
        audioAccessNote = verifiedVideoUrl
          ? 'Suno đã khóa luồng âm thanh rời (/api/forbidden) đối với truy cập công khai trên bài hát này. Bạn có thể tải Video MP4 (có sẵn âm thanh bên trong), Ảnh bìa JPEG, Lời TXT hoặc gói .ZIP bên dưới.'
          : 'Suno đã khóa luồng âm thanh rời (/api/forbidden) và bài hát chưa có Video MP4 công khai. Bạn vẫn có thể tải Ảnh bìa JPEG, Lời TXT hoặc gói .ZIP bên dưới; để xuất MP3/WAV, hãy tải tệp trực tiếp từ tài khoản Suno rồi nạp vào tab Xử lý tệp cục bộ.';
      } else {
        audioAccessNote = 'Không thể giải mã luồng âm thanh rời trực tiếp trên trình duyệt.';
      }
    }

    if (!audioBlob && !videoBlob && !coverBlob && !verifiedVideoUrl && !clip.lyrics) {
      return {
        ok: false,
        status: 'blocked_cors',
        httpStatus: null,
        reasonTitle: 'Không thể tải luồng media từ bài hát này',
        reasonDetail:
          'Bài hát chưa phát hành tệp media công khai cho trình duyệt ngoài. Hãy tải trực tiếp trên Suno.com và dùng tab Xử lý tệp cục bộ.',
        checkedEndpoints,
        canRetry: true,
      };
    }

    onProgress?.(100, 'Hoàn tất phân tích bài hát Suno.');
    return {
      ok: true,
      checkedEndpoints,
      track: {
        id: `${clip.id}-${Date.now()}`,
        sourceKind: 'remote_url',
        sourceUrl: effectiveCanonicalUrl,
        linkType: parsed.linkType,
        title: clip.title,
        creator: clip.creator,
        styleTags: clip.styleTags,
        lyrics: clip.lyrics,
        createdAtIso: clip.createdAtIso,
        audioBlob,
        audioFileName: audioBlob && audioExtension ? `${clip.id}.${audioExtension}` : null,
        audioMimeType,
        audioExtension,
        audioSourceKind,
        audioAccessNote,
        originalAudioBlob: null,
        originalAudioExtension: null,
        audioMeta:
          audioMeta ??
          (clip.durationSeconds
            ? {
                durationSeconds: clip.durationSeconds,
                sampleRate: 44100,
                channels: 2,
                peaks: [],
              }
            : null),
        coverBlob,
        coverPreviewUrl,
        videoBlob,
        videoFileName: verifiedVideoUrl ? `${clip.id}.mp4` : null,
        videoUrl: verifiedVideoUrl,
        videoSizeBytes,
      },
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        status: 'error',
        httpStatus: null,
        reasonTitle: 'Đã hủy hoặc quá thời gian kiểm tra',
        reasonDetail: 'Phiên kiểm tra kết nối đã bị dừng hoặc máy chủ phản hồi quá chậm.',
        checkedEndpoints,
        canRetry: true,
      };
    }

    return {
      ok: false,
      status: 'blocked_cors',
      httpStatus: null,
      reasonTitle: 'Không thể kết nối tới API công khai của Suno',
      reasonDetail:
        'Kết nối bị chặn bởi mạng hoặc trình duyệt. Bạn có thể tải tệp chính thức từ Suno.com rồi nạp vào tab Xử lý tệp cục bộ.',
      checkedEndpoints,
      canRetry: true,
    };
  }
}
