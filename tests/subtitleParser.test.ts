import { describe, expect, it } from 'vitest';
import {
  computeCaptionSpeechMatchRatio,
  findCaptionGaps,
  parseSubtitles,
} from '../server/src/utils/subtitleParser.js';

describe('subtitle parser & gap checker', () => {
  it('parses SRT subtitles and strips basic tags', () => {
    const srt = `1
00:00:00,000 --> 00:00:04,500
<i>Welcome</i> to AuraSpark!

2
00:00:09,500 --> 00:00:13,000
Feel the clean energy.
`;
    const cues = parseSubtitles(srt, 'srt');
    expect(cues).toHaveLength(2);
    expect(cues[0].text).toBe('Welcome to AuraSpark!');
    expect(cues[1].startTimeSec).toBe(9.5);

    const gaps = findCaptionGaps(cues, 15, 3);
    expect(gaps).toHaveLength(1);
    expect(gaps[0]).toEqual({ startTimeSec: 4.5, endTimeSec: 9.5, gapSec: 5 });
  });

  it('parses WebVTT subtitles', () => {
    const vtt = `WEBVTT

00:00.000 --> 00:03.200
Hello world

00:03.500 --> 00:06.000
Shop now today
`;
    const cues = parseSubtitles(vtt, 'vtt');
    expect(cues).toHaveLength(2);
    expect(cues[1].endTimeSec).toBe(6);
  });

  it('computes word overlap ratio between speech and caption', () => {
    expect(computeCaptionSpeechMatchRatio('feel the spark today', 'feel the spark')).toBe(0.75);
    expect(computeCaptionSpeechMatchRatio('completely different words', 'unrelated text')).toBe(0);
  });
});
