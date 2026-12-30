import { useEffect, useState, type RefObject } from 'react';
import { Play, Pause, SkipBack, SkipForward } from 'lucide-react';
import type { Severity, Violation } from '../types';
import { formatDuration } from '../utils/format';

interface VideoTimelinePlayerProps {
  videoRef: RefObject<HTMLVideoElement>;
  src: string;
  durationSec: number;
  violations: Violation[];
  activeViolationId: string | null;
  onSelectViolation: (v: Violation) => void;
}

const MARKER_COLORS: Record<Severity, string> = {
  critical: 'bg-rose-500/90 border-rose-300 shadow-rose-500/40',
  high: 'bg-orange-500/90 border-orange-300 shadow-orange-500/40',
  medium: 'bg-amber-400/90 border-amber-200 shadow-amber-400/40',
  low: 'bg-sky-400/90 border-sky-200 shadow-sky-400/40',
};

export function VideoTimelinePlayer({
  videoRef,
  src,
  durationSec,
  violations,
  activeViolationId,
  onSelectViolation,
}: VideoTimelinePlayerProps) {
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hovered, setHovered] = useState<Violation | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const onTime = () => setCurrentTime(el.currentTime);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
    };
  }, [videoRef]);

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) void el.play();
    else el.pause();
  };

  const sortedByTime = [...violations].sort((a, b) => a.startTimeSec - b.startTimeSec);
  const jumpRelative = (dir: -1 | 1) => {
    if (sortedByTime.length === 0) return;
    const idx = sortedByTime.findIndex((v) => v.id === activeViolationId);
    if (idx === -1) {
      onSelectViolation(dir === 1 ? sortedByTime[0] : sortedByTime[sortedByTime.length - 1]);
      return;
    }
    const nextIdx = (idx + dir + sortedByTime.length) % sortedByTime.length;
    onSelectViolation(sortedByTime[nextIdx]);
  };

  const safeDur = Math.max(durationSec, 0.1);
  const playheadPct = Math.min(100, (currentTime / safeDur) * 100);
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="glass-panel rounded-2xl overflow-hidden">
      <div className="bg-black aspect-video relative ring-1 ring-inset ring-white/[0.06]">
        <video
          ref={videoRef}
          src={src}
          controls
          preload="metadata"
          className="w-full h-full object-contain"
        />
      </div>

      {/* Studio NLE Timeline Scrubber */}
      <div className="p-4 space-y-3 bg-surface-900/90 border-t border-white/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlay}
              className="h-8 w-8 rounded-lg bg-brand-500/20 hover:bg-brand-500/35 border border-brand-500/40 flex items-center justify-center text-brand-300 transition"
              aria-label={playing ? 'Pause video' : 'Play video'}
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
            </button>
            <span className="font-mono text-xs text-white px-2.5 py-1 rounded-lg bg-surface-950/90 border border-white/[0.08] tabular-nums">
              {formatDuration(currentTime)} <span className="text-slate-500">/ {formatDuration(durationSec)}</span>
            </span>
          </div>

          {violations.length > 0 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => jumpRelative(-1)}
                title="Previous violation"
                className="px-2 py-1 rounded-lg bg-surface-950/80 hover:bg-white/[0.08] border border-white/[0.08] text-slate-300 hover:text-white flex items-center gap-1 text-[11px] transition"
              >
                <SkipBack className="h-3 w-3" />
                Prev
              </button>
              <button
                type="button"
                onClick={() => jumpRelative(1)}
                title="Next violation"
                className="px-2 py-1 rounded-lg bg-surface-950/80 hover:bg-white/[0.08] border border-white/[0.08] text-slate-300 hover:text-white flex items-center gap-1 text-[11px] transition"
              >
                Next
                <SkipForward className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        {/* Ruler ticks + Marker Track */}
        <div className="space-y-1">
          <div className="flex justify-between text-[10px] font-mono text-slate-500 px-0.5 tabular-nums">
            {ticks.map((t) => (
              <span key={t}>{formatDuration(safeDur * t)}</span>
            ))}
          </div>

          <div className="relative h-11 rounded-xl bg-surface-950 border border-white/[0.08] select-none overflow-visible">
            {/* Subtle vertical tick gridlines */}
            {ticks.slice(1, -1).map((t) => (
              <div
                key={t}
                className="absolute top-0 bottom-0 w-px bg-white/[0.05] pointer-events-none"
                style={{ left: `${t * 100}%` }}
              />
            ))}

            {/* Scrubber click track */}
            <div
              className="absolute inset-0 cursor-pointer rounded-xl"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                if (videoRef.current) videoRef.current.currentTime = pct * safeDur;
              }}
            />

            {/* Elapsed tint */}
            <div
              className="absolute top-0 bottom-0 left-0 bg-brand-500/[0.09] rounded-l-xl pointer-events-none"
              style={{ width: `${playheadPct}%` }}
            />

            {/* Violation bars */}
            {violations.map((v) => {
              const leftPct = Math.max(0, Math.min(98.5, (v.startTimeSec / safeDur) * 100));
              const rawWidthPct = ((Math.max(v.endTimeSec, v.startTimeSec + 0.6) - v.startTimeSec) / safeDur) * 100;
              const widthPct = Math.max(2.2, Math.min(100 - leftPct, rawWidthPct));
              const isSelected = activeViolationId === v.id;

              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectViolation(v);
                  }}
                  onMouseEnter={() => setHovered(v)}
                  onMouseLeave={() => setHovered(null)}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  aria-label={`Seek to ${v.timestampLabel}: ${v.title}`}
                  className={`absolute top-2.5 bottom-2.5 rounded-[4px] border transition-all duration-150 ${MARKER_COLORS[v.severity]} ${
                    isSelected
                      ? 'opacity-100 ring-2 ring-white shadow-lg scale-y-115 z-20'
                      : 'opacity-80 hover:opacity-100 hover:shadow-md z-10'
                  }`}
                />
              );
            })}

            {/* Playhead needle + diamond cap */}
            <div
              className="absolute -top-1 -bottom-0.5 w-[2px] bg-white shadow-[0_0_8px_rgba(255,255,255,0.75)] pointer-events-none z-30"
              style={{ left: `${playheadPct}%` }}
            >
              <div className="w-2.5 h-2.5 -ml-[4px] -mt-0.5 rotate-45 bg-white rounded-[1px] shadow" />
            </div>
          </div>
        </div>

        {/* Live hover preview / legend strip */}
        <div className="min-h-[22px] flex items-center justify-between gap-2 text-[11px]">
          {hovered ? (
            <div className="truncate text-slate-200 flex items-center gap-2">
              <span className="font-mono text-indigo-300 bg-brand-500/15 border border-brand-500/30 px-1.5 py-0.5 rounded text-[10px]">
                {hovered.timestampLabel}
              </span>
              <span className="uppercase font-bold text-[10px] tracking-wider text-slate-300">
                {hovered.severity}
              </span>
              <span className="truncate">{hovered.title}</span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-400">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-rose-500" />Critical</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-orange-500" />High</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-amber-400" />Medium</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-sky-400" />Low</span>
            </div>
          )}
          <span className="text-[10px] font-mono text-slate-500 shrink-0">
            {violations.length} marker{violations.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>
    </div>
  );
}
