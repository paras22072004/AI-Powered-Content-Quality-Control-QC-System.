import type { Severity } from '../schemas/rubric.schema.js';
import type { FinalRecommendation } from '../schemas/report.schema.js';
import type { Violation } from '../schemas/violation.schema.js';

/**
 * Documented compliance scoring formula:
 *
 *   baseScore = 100
 *   severityWeights:
 *     - critical: 25 pts
 *     - high:     12 pts
 *     - medium:    6 pts
 *     - low:       2 pts
 *
 *   verificationMultiplier:
 *     - confirmed:    1.0
 *     - likely:       0.75
 *     - needs_review: 0.4
 *
 *   penalty(v) = severityWeight(v.severity) * verificationMultiplier(v.verificationStatus)
 *   score = clamp(0, 100, round(100 - sum(penalty(v))))
 *
 * Recommendation thresholds:
 *   - 'fail':         any confirmed/likely critical violation OR score < 60
 *   - 'needs_review': score < 85 OR any unverified check OR any needs_review critical/high violation
 *   - 'pass':         otherwise
 */

export const SEVERITY_WEIGHTS: Record<Severity, number> = {
  critical: 25,
  high: 12,
  medium: 6,
  low: 2,
};

export const VERIFICATION_MULTIPLIERS: Record<Violation['verificationStatus'], number> = {
  confirmed: 1.0,
  likely: 0.75,
  needs_review: 0.4,
};

export const SCORING_FORMULA_DESCRIPTION =
  'Score = clamp(0, 100, round(100 - Σ(severityWeight × verificationMultiplier))), where weights are Critical=25, High=12, Medium=6, Low=2 and multipliers are Confirmed=1.0, Likely=0.75, Needs Review=0.40.';

export interface ScoringResult {
  complianceScore: number;
  finalRecommendation: FinalRecommendation;
  scoringBreakdown: {
    formulaDescription: string;
    baseScore: number;
    totalPenalty: number;
    penaltiesBySeverity: Record<Severity, number>;
    mandatoryViolationCount: number;
    coverageFactorApplied: boolean;
    finalScore: number;
  };
}

export function calculateComplianceScore(
  violations: Violation[],
  options?: {
    mandatoryGuidelineIds?: Set<string>;
    hasUnverifiedChecks?: boolean;
  }
): ScoringResult {
  const penaltiesBySeverity: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };

  let totalPenalty = 0;
  let mandatoryViolationCount = 0;
  let hasActionableCritical = false;
  let hasNeedsReviewSevere = false;

  for (const v of violations) {
    const weight = SEVERITY_WEIGHTS[v.severity] ?? 6;
    const multiplier = VERIFICATION_MULTIPLIERS[v.verificationStatus] ?? 0.5;
    const penalty = Number((weight * multiplier).toFixed(2));
    penaltiesBySeverity[v.severity] = Number((penaltiesBySeverity[v.severity] + penalty).toFixed(2));
    totalPenalty += penalty;

    if (options?.mandatoryGuidelineIds?.has(v.guidelineId)) {
      mandatoryViolationCount += 1;
    }
    if (v.severity === 'critical' && (v.verificationStatus === 'confirmed' || v.verificationStatus === 'likely')) {
      hasActionableCritical = true;
    }
    if ((v.severity === 'critical' || v.severity === 'high') && v.verificationStatus === 'needs_review') {
      hasNeedsReviewSevere = true;
    }
  }

  totalPenalty = Number(totalPenalty.toFixed(2));
  const finalScore = Math.max(0, Math.min(100, Math.round(100 - totalPenalty)));

  let finalRecommendation: FinalRecommendation = 'pass';
  if (hasActionableCritical || finalScore < 60) {
    finalRecommendation = 'fail';
  } else if (finalScore < 85 || hasNeedsReviewSevere || options?.hasUnverifiedChecks) {
    finalRecommendation = 'needs_review';
  }

  return {
    complianceScore: finalScore,
    finalRecommendation,
    scoringBreakdown: {
      formulaDescription: SCORING_FORMULA_DESCRIPTION,
      baseScore: 100,
      totalPenalty,
      penaltiesBySeverity,
      mandatoryViolationCount,
      coverageFactorApplied: false,
      finalScore,
    },
  };
}
