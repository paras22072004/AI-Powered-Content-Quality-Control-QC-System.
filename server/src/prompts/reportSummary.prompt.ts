import type { Violation } from '../schemas/violation.schema.js';
import type { ClientRubric } from '../schemas/rubric.schema.js';
import { SHARED_SECURITY_PREAMBLE } from './index.js';
import { wrapUntrustedBlock } from '../utils/sanitizer.js';

export function buildReportSummaryPrompt(params: {
  rubric: ClientRubric;
  videoFilename: string;
  durationSec: number;
  complianceScore: number;
  finalRecommendation: string;
  violations: Violation[];
  unverifiedChecks: string[];
}): string {
  const payload = {
    video: params.videoFilename,
    durationSec: params.durationSec,
    complianceScore: params.complianceScore,
    finalRecommendation: params.finalRecommendation,
    violationCount: params.violations.length,
    topViolations: params.violations.slice(0, 12).map((v) => ({
      time: v.timestampLabel,
      severity: v.severity,
      category: v.category,
      title: v.title,
      verificationStatus: v.verificationStatus,
    })),
    unverifiedChecks: params.unverifiedChecks,
  };

  return `
${SHARED_SECURITY_PREAMBLE}

TASK: Write a concise, business-focused executive summary for a video content quality control report for client "${params.rubric.clientName}" (Rubric: "${params.rubric.name}").
Do not exaggerate accuracy or claim findings are 100% certain where verificationStatus is "needs_review" or "likely". Mention any unverified checks honestly.

Report Data:
${wrapUntrustedBlock('report_data', JSON.stringify(payload, null, 2))}

Return valid JSON matching:
{
  "executiveSummary": "2-4 sentences summarizing overall compliance readiness and biggest issues.",
  "keyRisks": ["Up to 4 concise bullet points"],
  "prioritizedActions": ["Up to 4 concrete edit actions ranked by priority"]
}
`.trim();
}
