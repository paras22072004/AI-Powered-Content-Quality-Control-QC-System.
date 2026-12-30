import { parseTimestampToSeconds } from './timestamp.js';

export interface SubtitleCue {
  index: number;
  startTimeSec: number;
  endTimeSec: number;
  text: string;
}

/**
 * Parses SRT or WebVTT subtitle content into structured cues.
 */
export function parseSubtitles(content: string, formatHint?: 'srt' | 'vtt'): SubtitleCue[] {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const isVtt = formatHint === 'vtt' || normalized.trimStart().startsWith('WEBVTT');
  const cleaned = isVtt ? normalized.replace(/^WEBVTT[^\n]*\n+/, '') : normalized;

  const blocks = cleaned.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];
  let autoIndex = 1;

  for (const rawBlock of blocks) {
    const lines = rawBlock
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.startsWith('NOTE'));
    if (lines.length === 0) continue;

    let timeLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIdx === -1) continue;

    const timeLine = lines[timeLineIdx];
    const [startRaw, endRawWithSettings] = timeLine.split('-->').map((s) => s.trim());
    if (!startRaw || !endRawWithSettings) continue;

    const endRaw = endRawWithSettings.split(/\s+/)[0];
    const startTimeSec = parseTimestampToSeconds(startRaw);
    const endTimeSec = parseTimestampToSeconds(endRaw);
    const text = lines
      .slice(timeLineIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '') // strip basic HTML/VTT styling tags
      .trim();

    if (!text) continue;
    cues.push({
      index: autoIndex++,
      startTimeSec: Number(startTimeSec.toFixed(2)),
      endTimeSec: Number(Math.max(startTimeSec, endTimeSec).toFixed(2)),
      text,
    });
  }

  return cues.sort((a, b) => a.startTimeSec - b.startTimeSec);
}

/**
 * Deterministic check for subtitle gaps exceeding a threshold.
 */
export function findCaptionGaps(
  cues: SubtitleCue[],
  videoDurationSec: number,
  minGapSec = 3.0
): Array<{ startTimeSec: number; endTimeSec: number; gapSec: number }> {
  if (cues.length === 0) return [];
  const gaps: Array<{ startTimeSec: number; endTimeSec: number; gapSec: number }> = [];

  if (cues[0].startTimeSec >= minGapSec) {
    gaps.push({
      startTimeSec: 0,
      endTimeSec: cues[0].startTimeSec,
      gapSec: Number(cues[0].startTimeSec.toFixed(2)),
    });
  }

  for (let i = 0; i < cues.length - 1; i += 1) {
    const gap = cues[i + 1].startTimeSec - cues[i].endTimeSec;
    if (gap >= minGapSec) {
      gaps.push({
        startTimeSec: cues[i].endTimeSec,
        endTimeSec: cues[i + 1].startTimeSec,
        gapSec: Number(gap.toFixed(2)),
      });
    }
  }

  const tailGap = videoDurationSec - cues[cues.length - 1].endTimeSec;
  if (videoDurationSec > 0 && tailGap >= minGapSec) {
    gaps.push({
      startTimeSec: cues[cues.length - 1].endTimeSec,
      endTimeSec: Number(videoDurationSec.toFixed(2)),
      gapSec: Number(tailGap.toFixed(2)),
    });
  }

  return gaps;
}

/**
 * Computes word overlap ratio between transcript text and overlapping subtitle cues.
 */
export function computeCaptionSpeechMatchRatio(speechText: string, captionText: string): number {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 1);

  const speechWords = norm(speechText);
  const captionSet = new Set(norm(captionText));
  if (speechWords.length === 0) return 1;
  let matched = 0;
  for (const w of speechWords) {
    if (captionSet.has(w)) matched += 1;
  }
  return Number((matched / speechWords.length).toFixed(2));
}
