import type { ClientRubric } from '../schemas/rubric.schema.js';
import type { Violation } from '../schemas/violation.schema.js';
import { formatRubricForPrompt, SHARED_SECURITY_PREAMBLE } from './index.js';
import { wrapUntrustedBlock } from '../utils/sanitizer.js';

export function buildConsolidationPrompt(rubric: ClientRubric, candidateViolations: Violation[]): string {
  const simplified = candidateViolations.map((v) => ({
    id: v.id,
    guidelineId: v.guidelineId,
    category: v.category,
    title: v.title,
    description: v.description,
    startTimeSec: v.startTimeSec,
    endTimeSec: v.endTimeSec,
    severity: v.severity,
    evidenceType: v.evidenceType,
    evidenceDescription: v.evidenceDescription,
    isDeterministic: v.isDeterministic,
    detectionMethod: v.detectionMethod,
  }));

  return `
${SHARED_SECURITY_PREAMBLE}

TASK: Perform Stage 6 VIOLATION CONSOLIDATION on candidate QC findings.
Review the candidate findings and:
1. Merge duplicate findings describing the exact same violation across modalities or overlapping chunks.
2. Drop clearly contradictory findings (explain why).
3. Drop unsubstantiated findings that do not map to any rubric rule and are NOT deterministic technical defects.
4. Keep ALL deterministic FFmpeg/subtitle findings (isDeterministic=true) unless duplicated.
5. Refine titles, descriptions, severities, and actionable recommendations so the final report reads like an expert QA producer's review.

${formatRubricForPrompt(rubric)}

Candidate Violations:
${wrapUntrustedBlock('candidate_violations', JSON.stringify(simplified, null, 2))}

Return valid JSON matching:
{
  "decisions": [
    {
      "sourceIds": ["v-1", "v-2"],
      "action": "keep|merge|drop_contradictory|drop_duplicate|drop_unsubstantiated",
      "reason": "Brief rationale",
      "refinedTitle": "Optional concise title",
      "refinedDescription": "Optional refined description",
      "refinedRecommendation": "Optional concrete edit instruction",
      "refinedSeverity": "critical|high|medium|low",
      "refinedVerificationStatus": "confirmed|likely|needs_review"
    }
  ]
}
`.trim();
}
