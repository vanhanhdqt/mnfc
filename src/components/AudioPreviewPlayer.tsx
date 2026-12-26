import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { formatDuration } from '../core/formatters';

interface AudioPreviewPlayerProps {
  audioBlob: Blob | null;
  peaks: number[] | null;
  knownDurationSeconds: number | null;
  title: string;
  unavailableNote?: string | null;
  sourceNote?: string | null;
}

export const AudioPreviewPlayer: React.FC<AudioPreviewPlayerProps> = ({
  audioBlob,
  peaks,
  knownDurationSeconds,
  title,
  unavailableNote,
  sourceNote,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(knownDurationSeconds ?? 0);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setPlaybackError(null);
    setDuration(knownDurationSeconds ?? 0);

    if (!audioBlob) {
      setAudioUrl(null);
      return undefined;
    }

    const url = URL.createObjectURL(audioBlob);
    setAudioUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [audioBlob, knownDurationSeconds]);

  const bars = useMemo(() => {
    if (peaks && peaks.length > 0) {
      return peaks;
    }
    return Array.from({ length: 48 }, (_, idx) => 0.2 + ((idx * 17) % 7) * 0.08);
  }, [peaks]);

  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    setPlaybackError(null);

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setPlaybackError('Trình duyệt không thể phát luồng âm thanh này trực tiếp.');
      setIsPlaying(false);
    }
  };

  const handleSeek = (nextTime: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const toggleMute = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  if (!audioBlob || !audioUrl) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 leading-relaxed">
        {unavailableNote || 'Chưa có luồng âm thanh khả dụng để nghe thử.'}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <audio
        ref={audioRef}
        src={audioUrl}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setDuration(el.duration);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onError={() => {
          setIsPlaying(false);
          setPlaybackError('Không thể giải mã tệp âm thanh trong trình phát.');
        }}
      />

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? `Tạm dừng ${title}` : `Nghe thử ${title}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
        >
          {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 translate-x-0.5" />}
        </button>

        <div className="min-w-0 flex-1 space-y-2">
          {/* Waveform visual bars */}
          <div className="flex h-9 items-end gap-[2px]" aria-hidden="true">
            {bars.map((peak, index) => {
              const barRatio = index / bars.length;
              const isPlayed = barRatio <= progressRatio;
              return (
                <div
                  key={index}
                  className={`flex-1 rounded-xs transition-colors ${
                    isPlayed ? 'bg-amber-600' : 'bg-slate-300'
                  }`}
                  style={{ height: `${Math.max(18, Math.round(peak * 100))}%` }}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 1}
              step={0.05}
              value={currentTime}
              aria-label="Tua thời gian phát nhạc"
              onChange={(e) => handleSeek(Number(e.target.value))}
              className="h-2 flex-1 cursor-pointer accent-amber-600"
            />
            <span className="text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap shrink-0">
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleMute}
          aria-label={isMuted ? 'Bật âm thanh' : 'Tắt tiếng'}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
        >
          {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </div>

      {sourceNote && (
        <p className="mt-3 border-t border-slate-200 pt-2.5 text-xs text-slate-600 leading-relaxed">
          {sourceNote}
        </p>
      )}

      {playbackError && (
        <p role="alert" className="mt-2 text-xs font-medium text-red-700">
          {playbackError}
        </p>
      )}
    </div>
  );
};
