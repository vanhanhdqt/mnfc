import { SunoLinkType } from '../core/sunoUrl';

export interface AudioTechnicalMeta {
  durationSeconds: number;
  sampleRate: number;
  channels: number;
  peaks: number[];
}

export interface StudioTrackSession {
  id: string;
  sourceKind: 'remote_url' | 'local_file' | 'local_synthesized';
  sourceUrl: string;
  linkType: SunoLinkType | 'local';
  title: string;
  creator: string;
  styleTags?: string;
  lyrics: string;
  createdAtIso: string;

  // Real binary resources (only populated when genuinely loaded/verified)
  audioBlob: Blob | null;
  audioFileName: string | null;
  audioMimeType: string | null;
  audioExtension: string | null;
  audioSourceKind?: 'direct' | 'video_demux' | null;
  audioAccessNote?: string | null;
  originalAudioBlob: Blob | null;
  originalAudioExtension: string | null;
  audioMeta: AudioTechnicalMeta | null;

  coverBlob: Blob | null;
  coverPreviewUrl: string | null;

  videoBlob: Blob | null;
  videoFileName: string | null;
  videoUrl?: string | null;
  videoSizeBytes?: number | null;
}

export interface ProbeDiagnostic {
  ok: false;
  status: 'blocked_cors' | 'not_found' | 'error';
  httpStatus: number | null;
  reasonTitle: string;
  reasonDetail: string;
  checkedEndpoints: string[];
  canRetry: boolean;
}

export interface ProbeSuccess {
  ok: true;
  track: StudioTrackSession;
  checkedEndpoints: string[];
}

export type ProbeResult = ProbeSuccess | ProbeDiagnostic;

export interface ExportProgressState {
  active: boolean;
  formatLabel: string;
  percent: number;
  detail: string;
}
