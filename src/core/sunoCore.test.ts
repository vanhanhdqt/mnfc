import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSunoUrl } from './sunoUrl';
import {
  calculateWavByteSize,
  encodeWavFromChannelData,
  sanitizeFilename,
} from './wavEncoder';
import {
  formatByteSize,
  formatDuration,
  formatLyricsTxt,
  formatVietnamDateTime,
} from './formatters';
import {
  appendExportedFormat,
  filterHistoryRecords,
  parseImportedHistoryJson,
  upsertHistoryRecord,
  type HistoryRecord,
} from './historyStore';
import { parseSunoClipPayload } from './sunoClipParser';

test('parseSunoUrl detects song, share, hook, cdn, and direct media links', () => {
  const song = parseSunoUrl('https://suno.com/song/123e4567-e89b-12d3-a456-426614174000?sh=abc');
  assert.equal(song.valid, true);
  if (song.valid) {
    assert.equal(song.linkType, 'song');
    assert.equal(song.trackId, '123e4567-e89b-12d3-a456-426614174000');
    assert.equal(song.candidateAudioUrls[0], 'https://cdn1.suno.ai/123e4567-e89b-12d3-a456-426614174000.mp3');
  }

  const share = parseSunoUrl('https://suno.com/s/XyZ123AbC');
  assert.equal(share.valid, true);
  if (share.valid) {
    assert.equal(share.linkType, 'share');
    assert.equal(share.trackId, 'XyZ123AbC');
  }

  const hook = parseSunoUrl('https://app.suno.ai/hook/hook_98765');
  assert.equal(hook.valid, true);
  if (hook.valid) {
    assert.equal(hook.linkType, 'hook');
    assert.equal(hook.trackId, 'hook_98765');
  }

  const cdn = parseSunoUrl('https://cdn1.suno.ai/abcdef12-3456-7890-abcd-ef1234567890.mp3');
  assert.equal(cdn.valid, true);
  if (cdn.valid) {
    assert.equal(cdn.linkType, 'cdn');
    assert.equal(cdn.trackId, 'abcdef12-3456-7890-abcd-ef1234567890');
  }

  const direct = parseSunoUrl('https://audio.example.org/tracks/demo-song.mp3');
  assert.equal(direct.valid, true);
  if (direct.valid) {
    assert.equal(direct.linkType, 'direct_media');
    assert.equal(direct.trackId, 'demo-song');
  }
});

test('parseSunoUrl rejects empty, invalid syntax, unsafe protocol, and unsupported hosts', () => {
  const empty = parseSunoUrl('   ');
  assert.equal(empty.valid, false);
  if (!empty.valid) assert.equal(empty.errorCode, 'EMPTY_URL');

  const invalid = parseSunoUrl('not a url');
  assert.equal(invalid.valid, false);
  if (!invalid.valid) assert.equal(invalid.errorCode, 'INVALID_SYNTAX');

  const jsScheme = parseSunoUrl('javascript:alert(1)');
  assert.equal(jsScheme.valid, false);
  if (!jsScheme.valid) assert.equal(jsScheme.errorCode, 'UNSUPPORTED_PROTOCOL');

  const wrongHost = parseSunoUrl('https://youtube.com/watch?v=12345');
  assert.equal(wrongHost.valid, false);
  if (!wrongHost.valid) assert.equal(wrongHost.errorCode, 'UNSUPPORTED_HOST');

  const missingId = parseSunoUrl('https://suno.com/song/');
  assert.equal(missingId.valid, false);
  if (!missingId.valid) assert.equal(missingId.errorCode, 'MISSING_TRACK_ID');
});

test('encodeWavFromChannelData builds valid 16-bit PCM RIFF/WAVE header and clamps samples', () => {
  const left = new Float32Array([0, 0.5, -0.5, 2.0, -2.0]);
  const right = new Float32Array([0, -0.25, 0.25, 1.0, -1.0]);
  const bytes = encodeWavFromChannelData([left, right], 44100);

  assert.equal(bytes.length, calculateWavByteSize(5, 2));
  assert.equal(bytes.length, 44 + 5 * 2 * 2);

  const ascii = (start: number, len: number) =>
    String.fromCharCode(...bytes.slice(start, start + len));
  assert.equal(ascii(0, 4), 'RIFF');
  assert.equal(ascii(8, 4), 'WAVE');
  assert.equal(ascii(12, 4), 'fmt ');
  assert.equal(ascii(36, 4), 'data');

  const view = new DataView(bytes.buffer);
  assert.equal(view.getUint16(20, true), 1); // PCM
  assert.equal(view.getUint16(22, true), 2); // Stereo
  assert.equal(view.getUint32(24, true), 44100);
  assert.equal(view.getUint16(34, true), 16); // 16-bit
  assert.equal(view.getUint32(40, true), 20);

  // Clamped +2.0 -> 32767, -2.0 -> -32768
  assert.equal(view.getInt16(44 + 3 * 4, true), 32767);
  assert.equal(view.getInt16(44 + 4 * 4, true), -32768);
});

test('sanitizeFilename preserves Vietnamese NFC text and strips unsafe path characters', () => {
  assert.equal(sanitizeFilename('Bản Nhạc: Mùa Xuân / Suno*2026?'), 'Bản Nhạc Mùa Xuân Suno 2026');
  assert.equal(sanitizeFilename('   ///   ', 'mac-dinh'), 'mac-dinh');
});

test('formatters adhere to Vietnamese DD/MM/YYYY HH:mm, byte sizing, duration, and TXT output', () => {
  // 2026-11-23T05:30:00.000Z in Asia/Ho_Chi_Minh (+07:00) -> 23/11/2026 12:30
  assert.equal(formatVietnamDateTime('2026-11-23T05:30:00.000Z'), '23/11/2026 12:30');
  assert.equal(formatDuration(125), '02:05');
  assert.equal(formatByteSize(1536), '1,5 KB');
  assert.equal(formatByteSize(null), 'Chưa xác định');

  const txt = formatLyricsTxt({
    title: 'Đêm Hà Nội',
    creator: 'Minh Quân',
    sourceUrl: 'https://suno.com/song/demo',
    lyrics: '[Verse 1]\nGió thu về trên phố',
    exportedAtIso: '2026-11-23T05:30:00.000Z',
  });
  assert.match(txt, /TÊN BÀI HÁT: Đêm Hà Nội/);
  assert.match(txt, /23\/11\/2026 12:30/);
  assert.match(txt, /Gió thu về trên phố/);

  assert.throws(() =>
    formatLyricsTxt({
      title: 'Không lời',
      creator: 'AI',
      sourceUrl: '',
      lyrics: '   ',
      exportedAtIso: '2026-11-23T05:30:00.000Z',
    }),
  );
});

test('historyStore deduplicates URLs, tracks exported formats, filters, and validates JSON import', () => {
  const base: HistoryRecord = {
    id: 'rec-1',
    analyzedAt: '2026-11-23T05:30:00.000Z',
    sourceUrl: 'https://suno.com/song/abc1234',
    linkType: 'song',
    title: 'Ánh Trăng Phố Cổ',
    creator: 'Linh Chi',
    status: 'blocked_cors',
    statusDetail: 'CORS bị chặn bởi trình duyệt',
    exportedFormats: [],
    audioBytes: null,
  };

  let list = upsertHistoryRecord([], base);
  assert.equal(list.length, 1);

  list = appendExportedFormat(list, 'rec-1', 'wav');
  list = appendExportedFormat(list, 'rec-1', 'wav'); // no duplicates
  assert.deepEqual(list[0].exportedFormats, ['wav']);

  const localRec: HistoryRecord = {
    id: 'rec-2',
    analyzedAt: '2026-11-23T06:00:00.000Z',
    sourceUrl: 'local://test.mp3',
    linkType: 'local',
    title: 'Khúc Giao Mùa',
    creator: 'Studio Local',
    status: 'local_studio',
    statusDetail: 'Tệp cục bộ trên thiết bị',
    exportedFormats: ['zip'],
    audioBytes: 102400,
  };
  list = upsertHistoryRecord(list, localRec);
  assert.equal(list.length, 2);

  assert.equal(filterHistoryRecords(list, 'giao mùa', 'all').length, 1);
  assert.equal(filterHistoryRecords(list, '', 'failed').length, 1);
  assert.equal(filterHistoryRecords(list, '', 'local').length, 1);

  const roundTrip = parseImportedHistoryJson(JSON.stringify(list));
  assert.equal(roundTrip.length, 2);
  assert.throws(() => parseImportedHistoryJson('{"invalid": true}'));
});

test('parseSunoClipPayload extracts metadata, skips /api/forbidden audio_url, and uses media_urls', () => {
  const clip = parseSunoClipPayload({
    id: '226e9571-0e3b-49fd-9432-3eb2f4d66597',
    title: 'Mười Điều Bất Biến',
    display_name: 'LocalDrums2724',
    handle: 'localdrums2724',
    audio_url: 'https://studio-api.prod.suno.com/api/forbidden',
    video_url: 'https://cdn1.suno.ai/226e9571-0e3b-49fd-9432-3eb2f4d66597.mp4',
    image_large_url: 'https://cdn2.suno.ai/cover.jpeg',
    media_urls: [
      {
        url: 'https://d2lwuy8qc234o3.cloudfront.net/1/clip/226e9571-0e3b-49fd-9432-3eb2f4d66597.m4a',
        content_type: 'm4a-opus',
      },
    ],
    metadata: {
      tags: 'Acoustic ballad, 66 BPM',
      prompt: '[Verse 1]\nLời ca vang lên',
      duration: 286.2,
    },
    created_at: '2026-11-23T10:00:00.000Z',
    is_public: true,
  });

  assert.equal(clip.title, 'Mười Điều Bất Biến');
  assert.equal(clip.creator, 'LocalDrums2724 (@localdrums2724)');
  assert.equal(clip.styleTags, 'Acoustic ballad, 66 BPM');
  assert.equal(clip.lyrics, '[Verse 1]\nLời ca vang lên');
  assert.equal(clip.durationSeconds, 286.2);
  assert.equal(clip.audioCandidates.length, 1);
  assert.equal(clip.audioCandidates[0].extension, 'm4a');
  assert.equal(clip.coverUrl, 'https://cdn2.suno.ai/cover.jpeg');
  assert.equal(clip.videoUrl, 'https://cdn1.suno.ai/226e9571-0e3b-49fd-9432-3eb2f4d66597.mp4');
});

