import { useRef, useState } from 'react';
import {
  UploadCloud,
  Film,
  Volume2,
  VolumeX,
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Clock,
  HardDrive,
  Maximize2,
  Gauge,
  Subtitles,
} from 'lucide-react';
import type { VideoMetadata } from '../types';
import { api } from '../services/api';
import { formatBytes, formatDuration } from '../utils/format';

interface VideoUploadZoneProps {
  video: VideoMetadata | null;
  maxSizeMb: number;
  maxDurationSec: number;
  onUploaded: (video: VideoMetadata | null) => void;
}

export function VideoUploadZone({ video, maxSizeMb, maxDurationSec, onUploaded }: VideoUploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setError(null);
    const ext = file.name.toLowerCase().split('.').pop();
    if (!ext || !['mp4', 'mov', 'webm'].includes(ext)) {
      setError(`Unsupported file format ".${ext ?? ''}". Please upload MP4, MOV, or WebM.`);
      return;
    }
    if (file.size > maxSizeMb * 1024 * 1024) {
      setError(`File exceeds ${maxSizeMb} MB limit (${formatBytes(file.size)}).`);
      return;
    }

    setUploading(true);
    try {
      const meta = await api.uploadVideo(file);
      onUploaded(meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload video.');
    } finally {
      setUploading(false);
    }
  };

  if (video) {
    return (
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.06] bg-white/[0.015]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-7 w-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">{video.originalFilename}</div>
              <div className="text-[11px] text-emerald-300/80">Validated via FFprobe • Ready for analysis</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onUploaded(null)}
            className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-500/30 text-slate-300 hover:text-rose-200 flex items-center gap-1.5 shrink-0 transition"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Replace
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 p-5 items-center">
          <div className="md:col-span-6 rounded-xl overflow-hidden bg-black ring-1 ring-white/[0.08] aspect-video flex items-center justify-center shadow-lg">
            <video
              src={api.getVideoStreamUrl(video.id)}
              controls
              preload="metadata"
              className="w-full h-full object-contain"
            />
          </div>

          <div className="md:col-span-6 grid grid-cols-2 gap-3 text-xs">
            {[
              { icon: Clock, label: 'Duration', val: formatDuration(video.durationSec) },
              { icon: HardDrive, label: 'File Size', val: formatBytes(video.sizeBytes) },
              { icon: Maximize2, label: 'Resolution', val: `${video.width} × ${video.height}` },
              { icon: Gauge, label: 'Frame Rate', val: `${video.frameRate} fps` },
              { icon: Film, label: 'Video Codec', val: video.videoCodec.toUpperCase() },
              {
                icon: video.hasAudio ? Volume2 : VolumeX,
                label: 'Audio Track',
                val: video.hasAudio ? video.audioCodec?.toUpperCase() ?? 'YES' : 'Missing',
                tone: video.hasAudio ? 'text-emerald-300' : 'text-amber-300',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="p-3 rounded-xl bg-surface-950/65 border border-white/[0.06] space-y-1"
                >
                  <div className="text-slate-500 text-[10px] font-medium uppercase tracking-wider flex items-center gap-1.5">
                    <Icon className="h-3 w-3" />
                    {item.label}
                  </div>
                  <div className={`font-semibold font-mono text-xs ${item.tone ?? 'text-slate-100'}`}>
                    {item.val}
                  </div>
                </div>
              );
            })}
            <div className="col-span-2 px-3 py-2.5 rounded-xl bg-surface-950/65 border border-white/[0.06] flex items-center gap-2.5">
              <Subtitles className="h-4 w-4 text-teal-400 shrink-0" />
              <div className="text-[11px] text-slate-300 truncate">
                {video.embeddedSubtitleStreams.length > 0
                  ? `${video.embeddedSubtitleStreams.length} embedded subtitle track(s) (${video.embeddedSubtitleStreams.map((s) => s.codec).join(', ')})`
                  : 'No embedded subtitles found — attach SRT/VTT below if available'}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void handleFile(f);
        }}
        onClick={() => !uploading && inputRef.current?.click()}
        className={`relative overflow-hidden rounded-2xl border-2 border-dashed px-8 py-12 text-center cursor-pointer transition-all duration-200 ${
          dragging
            ? 'border-brand-400 bg-brand-500/10 scale-[1.005]'
            : 'border-white/[0.12] bg-surface-900/55 hover:border-brand-500/50 hover:bg-surface-900/80'
        }`}
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-brand-500/[0.04] to-transparent" />
        <input
          ref={inputRef}
          type="file"
          accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            e.target.value = '';
          }}
        />
        {uploading ? (
          <div className="relative flex flex-col items-center gap-3.5">
            <div className="h-14 w-14 rounded-2xl bg-brand-500/15 border border-brand-500/30 flex items-center justify-center">
              <Loader2 className="h-7 w-7 text-indigo-300 animate-spin" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Uploading & inspecting video metadata...</p>
              <p className="text-xs text-slate-400 mt-1">Running FFprobe container & stream validation</p>
            </div>
          </div>
        ) : (
          <div className="relative flex flex-col items-center gap-4">
            <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-brand-500/20 to-teal-500/10 border border-white/[0.1] shadow-lg flex items-center justify-center">
              {dragging ? (
                <Film className="h-8 w-8 text-indigo-300" />
              ) : (
                <UploadCloud className="h-8 w-8 text-indigo-200" />
              )}
            </div>
            <div className="space-y-1.5">
              <p className="text-[15px] font-semibold text-white">
                Drop your video here, or <span className="text-indigo-300 underline decoration-indigo-400/50 underline-offset-4">browse files</span>
              </p>
              <p className="text-xs text-slate-400">
                Up to <span className="text-slate-200 font-medium">{maxSizeMb} MB</span> • Max duration{' '}
                <span className="text-slate-200 font-medium">{Math.round(maxDurationSec / 60)} min</span>
              </p>
            </div>
            <div className="flex items-center gap-2 pt-1">
              {['MP4', 'MOV', 'WebM'].map((fmt) => (
                <span
                  key={fmt}
                  className="text-[10px] font-mono font-semibold tracking-wider px-2.5 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.09] text-slate-300"
                >
                  {fmt}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="mt-3 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
