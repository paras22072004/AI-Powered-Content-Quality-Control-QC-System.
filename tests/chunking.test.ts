import { describe, expect, it } from 'vitest';
import { computeAdaptiveFrameInterval, planVideoChunks } from '../server/src/utils/chunking.js';

describe('chunking & adaptive frame sampling', () => {
  it('returns single chunk for short videos', () => {
    const chunks = planVideoChunks(45, 60, 3);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toEqual({
      index: 0,
      startSec: 0,
      endSec: 45,
      durationSec: 45,
      offsetSec: 0,
      overlapWithPreviousSec: 0,
    });
  });

  it('splits long videos with accurate overlap offsets', () => {
    const chunks = planVideoChunks(150, 60, 5);
    expect(chunks.length).toBe(3);
    expect(chunks[0].startSec).toBe(0);
    expect(chunks[0].endSec).toBe(60);
    expect(chunks[1].startSec).toBe(55);
    expect(chunks[1].offsetSec).toBe(55);
    expect(chunks[1].overlapWithPreviousSec).toBe(5);
    expect(chunks[chunks.length - 1].endSec).toBe(150);
  });

  it('handles zero-length videos cleanly', () => {
    expect(planVideoChunks(0)).toEqual([]);
  });

  it('adjusts frame interval adaptively when maxFramesPerChunk would be exceeded', () => {
    const shortPlan = computeAdaptiveFrameInterval(20, 2, 24);
    expect(shortPlan.intervalSec).toBe(2);
    expect(shortPlan.estimatedFrames).toBe(10);

    const longPlan = computeAdaptiveFrameInterval(120, 2, 20);
    expect(longPlan.estimatedFrames).toBe(20);
    expect(longPlan.intervalSec).toBe(6);
  });
});
