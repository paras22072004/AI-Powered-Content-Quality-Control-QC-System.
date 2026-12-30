import { describe, expect, it } from 'vitest';
import { ClientRubricSchema } from '../server/src/schemas/rubric.schema.js';
import { StageAudioOutputSchema, ViolationSchema } from '../server/src/schemas/violation.schema.js';

describe('Zod schema validation', () => {
  it('validates a complete structured violation', () => {
    const valid = ViolationSchema.safeParse({
      id: 'v-1234',
      guidelineId: 'rule-no-competitor',
      category: 'competitor_visibility',
      title: 'Competitor logo shown',
      description: 'VoltMax logo visible in center frame.',
      startTimeSec: 5,
      endTimeSec: 10,
      timestampLabel: '00:05 - 00:10',
      severity: 'critical',
      confidenceLevel: 'high',
      confidenceScore: 0.91,
      evidenceType: 'visual',
      evidenceDescription: 'Frame at 00:06 clearly shows VOLTMAX wordmark.',
      recommendedCorrection: 'Replace or blur clip from 00:05 to 00:10.',
      detectionMethod: 'ai_visual_analysis',
      verificationStatus: 'confirmed',
    });
    expect(valid.success).toBe(true);
  });

  it('rejects out-of-range confidenceScore or negative timestamps', () => {
    const bad = ViolationSchema.safeParse({
      id: 'v-bad',
      guidelineId: 'r-1',
      category: 'visual_quality',
      title: 'Bad',
      description: 'Bad data',
      startTimeSec: -3,
      endTimeSec: 5,
      timestampLabel: '00:00',
      severity: 'high',
      confidenceLevel: 'high',
      confidenceScore: 1.5,
      evidenceType: 'visual',
      evidenceDescription: 'x',
      recommendedCorrection: 'y',
      detectionMethod: 'ai_visual_analysis',
      verificationStatus: 'confirmed',
    });
    expect(bad.success).toBe(false);
  });

  it('recovers gracefully from unknown enum category in raw AI audio output', () => {
    const out = StageAudioOutputSchema.safeParse({
      transcriptStatus: 'confirmed',
      transcriptSegments: [],
      violations: [
        {
          guidelineId: 'r-1',
          category: 'invented_category_from_llm',
          title: 'Flagged phrase',
          description: 'Contains restricted claim.',
          startTimeSec: 1,
          endTimeSec: 3,
          severity: 'high',
          confidenceLevel: 'medium',
          confidenceScore: 0.72,
          evidenceType: 'audio',
          evidenceDescription: 'Heard phrase.',
        },
      ],
    });
    expect(out.success).toBe(true);
    if (out.success) {
      expect(out.data.violations[0].category).toBe('custom');
    }
  });

  it('validates dynamic client rubrics', () => {
    const rubric = ClientRubricSchema.safeParse({
      id: 'rub-1',
      name: 'Test Rubric',
      rules: [
        {
          id: 'r1',
          title: 'No profanity',
          description: 'Zero abusive words allowed.',
          category: 'inappropriate_language',
          severity: 'high',
          mandatory: true,
          evaluationModalities: ['audio', 'caption'],
        },
      ],
    });
    expect(rubric.success).toBe(true);
  });
});
