/**
 * Timestamp formatting, parsing, clamping, and chunk offset mapping utilities.
 */

export function formatTimestamp(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds >= 0 ? seconds : 0;
  const totalSec = Math.floor(safe);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatTimestampRange(startSec: number, endSec: number): string {
  const start = Math.max(0, startSec);
  const end = Math.max(start, endSec);
  const startLabel = formatTimestamp(start);
  const endLabel = formatTimestamp(end);
  if (startLabel === endLabel) {
    return startLabel;
  }
  return `${startLabel} - ${endLabel}`;
}

export function parseTimestampToSeconds(value: string): number {
  const trimmed = value.trim().replace(',', '.');
  if (!trimmed) return 0;

  // Support plain numeric seconds
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    return Number.parseFloat(trimmed);
  }

  const parts = trimmed.split(':').map((p) => Number.parseFloat(p));
  if (parts.some((n) => Number.isNaN(n) || n < 0)) {
    return 0;
  }

  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return 0;
}

/**
 * Maps a chunk-relative timestamp back to the original full video timeline,
 * clamped safely to [0, totalDurationSec].
 */
export function mapChunkTimestampToGlobal(
  localTimeSec: number,
  chunkOffsetSec: number,
  totalDurationSec: number
): number {
  const safeLocal = Number.isFinite(localTimeSec) ? Math.max(0, localTimeSec) : 0;
  const safeOffset = Number.isFinite(chunkOffsetSec) ? Math.max(0, chunkOffsetSec) : 0;
  const safeTotal = Number.isFinite(totalDurationSec) && totalDurationSec > 0 ? totalDurationSec : Infinity;
  const global = safeOffset + safeLocal;
  return Number(Math.min(global, safeTotal).toFixed(2));
}

export function clampRange(
  startSec: number,
  endSec: number,
  totalDurationSec: number
): { startTimeSec: number; endTimeSec: number } {
  const maxDur = Number.isFinite(totalDurationSec) && totalDurationSec > 0 ? totalDurationSec : Number.MAX_SAFE_INTEGER;
  const start = Math.max(0, Math.min(Number.isFinite(startSec) ? startSec : 0, maxDur));
  const rawEnd = Number.isFinite(endSec) ? endSec : start;
  const end = Math.max(start, Math.min(rawEnd, maxDur));
  return {
    startTimeSec: Number(start.toFixed(2)),
    endTimeSec: Number(end.toFixed(2)),
  };
}
