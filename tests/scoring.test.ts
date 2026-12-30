import { describe, expect, it } from 'vitest';
import { calculateComplianceScore } from '../server/src/utils/scoring.js';
import type { Violation } from '../server/src/schemas/violation.schema.js';

const mkViolation = (
  severity: Violation['severity'],
  verificationStatus: Violation['verificationStatus'],
  guidelineId = 'r-1'
): Violation => ({
  id: `v-${severity}-${verificationStatus}`,
  guidelineId,
  category: 'brand_safety',
  title: 'Test issue',
  description: 'Test',
  startTimeSec: 0,
  endTimeSec: 2,
  timestampLabel: '00:00 - 00:02',
  severity,
  confidenceLevel: 'high',
  confidenceScore: 0.9,
  evidenceType: 'visual',
  evidenceDescription: 'Obs',
  recommendedCorrection: 'Fix',
  detectionMethod: 'ai_visual_analysis',
  verificationStatus,
  isDeterministic: false,
});

describe('compliance score calculation', () => {
  it('returns 100 and PASS when zero violations and no unverified checks', () => {
    const res = calculateComplianceScore([]);
    expect(res.complianceScore).toBe(100);
    expect(res.finalRecommendation).toBe('pass');
  });

  it('applies documented severity × verification multipliers', () => {
    // critical confirmed = 25*1 = 25; high likely = 12*0.75 = 9; medium needs_review = 6*0.4 = 2.4
    // total = 36.4 => round(100 - 36.4) = 64
    const res = calculateComplianceScore(
      [
        mkViolation('critical', 'confirmed', 'm-1'),
        mkViolation('high', 'likely', 'm-2'),
        mkViolation('medium', 'needs_review', 'o-1'),
      ],
      { mandatoryGuidelineIds: new Set(['m-1', 'm-2']) }
    );
    expect(res.scoringBreakdown.totalPenalty).toBe(36.4);
    expect(res.complianceScore).toBe(64);
    expect(res.scoringBreakdown.mandatoryViolationCount).toBe(2);
    expect(res.finalRecommendation).toBe('fail'); // confirmed critical always fails
  });

  it('returns needs_review when unverified checks exist even with 100 score', () => {
    const res = calculateComplianceScore([], { hasUnverifiedChecks: true });
    expect(res.complianceScore).toBe(100);
    expect(res.finalRecommendation).toBe('needs_review');
  });

  it('clamps score at 0 minimum', () => {
    const many = Array.from({ length: 6 }, () => mkViolation('critical', 'confirmed'));
    const res = calculateComplianceScore(many);
    expect(res.complianceScore).toBe(0);
    expect(res.finalRecommendation).toBe('fail');
  });
});
