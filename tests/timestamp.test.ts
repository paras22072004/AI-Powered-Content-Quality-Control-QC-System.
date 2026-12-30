import { describe, expect, it } from 'vitest';
import {
  clampRange,
  formatTimestamp,
  formatTimestampRange,
  mapChunkTimestampToGlobal,
  parseTimestampToSeconds,
} from '../server/src/utils/timestamp.js';

describe('timestamp utilities', () => {
  it('formats seconds into MM:SS and HH:MM:SS', () => {
    expect(formatTimestamp(0)).toBe('00:00');
    expect(formatTimestamp(65)).toBe('01:05');
    expect(formatTimestamp(3661)).toBe('01:01:01');
    expect(formatTimestamp(-5)).toBe('00:00');
  });

  it('formats ranges concisely', () => {
    expect(formatTimestampRange(12, 12.4)).toBe('00:12');
    expect(formatTimestampRange(12, 18)).toBe('00:12 - 00:18');
  });

  it('parses SRT/VTT/numeric timestamps accurately', () => {
    expect(parseTimestampToSeconds('00:01:23,450')).toBeCloseTo(83.45, 2);
    expect(parseTimestampToSeconds('02:30.5')).toBeCloseTo(150.5, 2);
    expect(parseTimestampToSeconds('42')).toBe(42);
    expect(parseTimestampToSeconds('invalid')).toBe(0);
  });

  it('maps chunk-relative timestamps to global video timeline safely', () => {
    expect(mapChunkTimestampToGlobal(12.5, 60, 180)).toBe(72.5);
    expect(mapChunkTimestampToGlobal(90, 120, 180)).toBe(180); // clamped
    expect(mapChunkTimestampToGlobal(-4, 57, 180)).toBe(57);
  });

  it('clamps invalid or out-of-bounds ranges', () => {
    expect(clampRange(-2, 10, 8)).toEqual({ startTimeSec: 0, endTimeSec: 8 });
    expect(clampRange(5, 3, 20)).toEqual({ startTimeSec: 5, endTimeSec: 5 });
  });
});
