/**
 * Video chunk planning and adaptive frame sampling utilities.
 * Ensures accurate offset preservation and overlap across chunk boundaries.
 */

export interface VideoChunkPlan {
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  /** Offset added to chunk-relative timestamps to restore original video time. */
  offsetSec: number;
  /** Overlap seconds shared with previous chunk (0 for first chunk). */
  overlapWithPreviousSec: number;
}

export function planVideoChunks(
  totalDurationSec: number,
  chunkDurationSec = 60,
  overlapSec = 3
): VideoChunkPlan[] {
  const safeDuration = Number.isFinite(totalDurationSec) ? Math.max(0, totalDurationSec) : 0;
  if (safeDuration === 0) return [];

  const safeChunk = Math.max(5, chunkDurationSec);
  const safeOverlap = Math.min(Math.max(0, overlapSec), safeChunk * 0.4);

  if (safeDuration <= safeChunk) {
    return [
      {
        index: 0,
        startSec: 0,
        endSec: Number(safeDuration.toFixed(2)),
        durationSec: Number(safeDuration.toFixed(2)),
        offsetSec: 0,
        overlapWithPreviousSec: 0,
      },
    ];
  }

  const chunks: VideoChunkPlan[] = [];
  const step = safeChunk - safeOverlap;
  let start = 0;
  let index = 0;

  while (start < safeDuration) {
    const end = Math.min(start + safeChunk, safeDuration);
    const actualDuration = end - start;
    // Avoid creating a tiny trailing sliver chunk (< 4s) if it can fold into previous chunk
    if (chunks.length > 0 && actualDuration < 4 && safeDuration - chunks[chunks.length - 1].startSec <= safeChunk + 5) {
      const prev = chunks[chunks.length - 1];
      prev.endSec = Number(safeDuration.toFixed(2));
      prev.durationSec = Number((prev.endSec - prev.startSec).toFixed(2));
      break;
    }

    chunks.push({
      index,
      startSec: Number(start.toFixed(2)),
      endSec: Number(end.toFixed(2)),
      durationSec: Number(actualDuration.toFixed(2)),
      offsetSec: Number(start.toFixed(2)),
      overlapWithPreviousSec: index === 0 ? 0 : Number(safeOverlap.toFixed(2)),
    });

    if (end >= safeDuration) break;
    start += step;
    index += 1;
  }

  return chunks;
}

/**
 * Computes an adaptive frame sampling interval for a chunk so long videos
 * stay cost-bounded while short videos get crisp temporal coverage.
 */
export function computeAdaptiveFrameInterval(
  chunkDurationSec: number,
  requestedIntervalSec = 2,
  maxFramesPerChunk = 24
): { intervalSec: number; estimatedFrames: number } {
  const safeDur = Math.max(1, chunkDurationSec);
  const safeMax = Math.max(1, maxFramesPerChunk);
  const baseInterval = Math.max(0.5, requestedIntervalSec);

  const estimatedAtBase = Math.ceil(safeDur / baseInterval);
  if (estimatedAtBase <= safeMax) {
    return {
      intervalSec: Number(baseInterval.toFixed(2)),
      estimatedFrames: Math.max(1, estimatedAtBase),
    };
  }

  const adjusted = safeDur / safeMax;
  return {
    intervalSec: Number(adjusted.toFixed(2)),
    estimatedFrames: safeMax,
  };
}
