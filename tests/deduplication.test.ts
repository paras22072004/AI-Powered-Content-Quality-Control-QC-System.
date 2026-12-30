import { describe, expect, it } from 'vitest';
import { deduplicateViolations } from '../server/src/utils/deduplication.js';
import type { Violation } from '../server/src/schemas/violation.schema.js';

const base = (overrides: Partial<Violation>): Violation => ({
  id: 'v-1',
  guidelineId: 'rule-no-competitor',
  category: 'competitor_visibility',
  title: 'VoltMax competitor logo visible',
  description: 'Detected VoltMax competitor branding on screen.',
  startTimeSec: 5,
  endTimeSec: 8,
  timestampLabel: '00:05 - 00:08',
  severity: 'high',
  confidenceLevel: 'medium',
  confidenceScore: 0.7,
  evidenceType: 'visual',
  evidenceDescription: 'Frame shows VoltMax card.',
  recommendedCorrection: 'Blur logo.',
  detectionMethod: 'ai_visual_analysis',
  verificationStatus: 'likely',
  isDeterministic: false,
  ...overrides,
});

describe('violation deduplication & consolidation', () => {
  it('merges overlapping duplicate findings and widens interval', () => {
    const result = deduplicateViolations([
      base({ id: 'v-1', startTimeSec: 5, endTimeSec: 8, severity: 'high', confidenceScore: 0.72 }),
      base({
        id: 'v-2',
        startTimeSec: 7,
        endTimeSec: 10.5,
        severity: 'critical',
        confidenceScore: 0.91,
        verificationStatus: 'confirmed',
        evidenceDescription: 'Second chunk frame confirms VoltMax.',
      }),
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].startTimeSec).toBe(5);
    expect(result[0].endTimeSec).toBe(10.5);
    expect(result[0].severity).toBe('critical');
    expect(result[0].verificationStatus).toBe('confirmed');
    expect(result[0].mergedFromIds).toEqual(expect.arrayContaining(['v-1', 'v-2']));
  });

  it('keeps distinct findings far apart in time', () => {
    const result = deduplicateViolations([
      base({ id: 'v-1', startTimeSec: 2, endTimeSec: 4 }),
      base({ id: 'v-2', startTimeSec: 30, endTimeSec: 33 }),
    ]);
    expect(result).toHaveLength(2);
  });

  it('sorts by severity descending then timestamp ascending', () => {
    const result = deduplicateViolations([
      base({ id: 'v-low', severity: 'low', startTimeSec: 1, endTimeSec: 2, guidelineId: 'r-low', category: 'brand_consistency' }),
      base({ id: 'v-crit', severity: 'critical', startTimeSec: 15, endTimeSec: 17, guidelineId: 'r-crit', category: 'restricted_claims' }),
      base({ id: 'v-high', severity: 'high', startTimeSec: 4, endTimeSec: 6, guidelineId: 'r-high', category: 'logo_placement' }),
    ]);
    expect(result.map((r) => r.id)).toEqual(['v-crit', 'v-high', 'v-low']);
  });

  it('preserves exact deterministic interval when merged with a broader AI finding', () => {
    const result = deduplicateViolations([
      base({
        id: 'v-ai-broad',
        guidelineId: 'rule-technical-quality',
        category: 'audio_quality',
        title: 'Prolonged silence detected in chunk',
        description: 'Audio appears silent throughout chunk.',
        startTimeSec: 0,
        endTimeSec: 24,
        isDeterministic: false,
        detectionMethod: 'ai_audio_analysis',
        verificationStatus: 'likely',
      }),
      base({
        id: 'v-det-exact',
        guidelineId: 'rule-technical-quality',
        category: 'audio_quality',
        title: 'Prolonged silence detected',
        description: 'Prolonged silence below -38dB detected deterministically (4.0s duration).',
        startTimeSec: 15,
        endTimeSec: 19,
        isDeterministic: true,
        detectionMethod: 'deterministic_ffmpeg',
        verificationStatus: 'confirmed',
      }),
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].startTimeSec).toBe(15);
    expect(result[0].endTimeSec).toBe(19);
    expect(result[0].detectionMethod).toBe('deterministic_ffmpeg');
    expect(result[0].isDeterministic).toBe(true);
  });

  it('never collapses distinct deterministic defects on overlapping timelines', () => {
    const result = deduplicateViolations([
      base({
        id: 'v-freeze',
        guidelineId: 'rule-technical-quality',
        category: 'visual_quality',
        title: 'Static/frozen video segment detected',
        startTimeSec: 0,
        endTimeSec: 19,
        isDeterministic: true,
        detectionMethod: 'deterministic_ffmpeg',
        verificationStatus: 'confirmed',
      }),
      base({
        id: 'v-black',
        guidelineId: 'rule-technical-quality',
        category: 'visual_quality',
        title: 'Black video frames detected',
        startTimeSec: 15,
        endTimeSec: 19,
        isDeterministic: true,
        detectionMethod: 'deterministic_ffmpeg',
        verificationStatus: 'confirmed',
      }),
    ]);

    expect(result).toHaveLength(2);
  });
});
