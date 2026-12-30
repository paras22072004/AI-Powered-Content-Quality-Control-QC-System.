import type { ClientRubric } from '../schemas/rubric.schema.js';
import type { TranscriptSegment } from '../schemas/violation.schema.js';
import { formatRubricForPrompt, SHARED_SECURITY_PREAMBLE } from './index.js';
import { wrapUntrustedBlock } from '../utils/sanitizer.js';

export function buildContextualAnalysisPrompt(params: {
  rubric: ClientRubric;
  videoDurationSec: number;
  transcriptSegments: TranscriptSegment[];
  visualSummary: string;
  captionSummary: string;
  brandLogoGloballyDetected: boolean | null;
  ctaGloballyDetected: boolean | null;
  deterministicNotes: string[];
}): string {
  const {
    rubric,
    videoDurationSec,
    transcriptSegments,
    visualSummary,
    captionSummary,
    brandLogoGloballyDetected,
    ctaGloballyDetected,
    deterministicNotes,
  } = params;

  const transcriptText = transcriptSegments.length
    ? transcriptSegments.map((s) => `[${s.startTimeSec.toFixed(1)}s-${s.endTimeSec.toFixed(1)}s] ${s.text}`).join('\n')
    : '(No spoken transcript available)';

  return `
${SHARED_SECURITY_PREAMBLE}

TASK: Perform Stage 5 CONTEXTUAL & SEMANTIC CROSS-MODAL ANALYSIS across the full video (${videoDurationSec.toFixed(2)}s).

Analyze relationships between audio dialogue, visuals, on-screen text/captions, overall narrative, and client guidelines to detect:
- Contradictions between spoken claims and shown visuals.
- Misleading, exaggerated, or unsupported product claims (e.g., absolute guarantees without disclaimer).
- Missing mandatory disclosures, brand logo presence, or end-screen Call-To-Action (CTA).
- Context-dependent brand safety or competitor framing issues.

Cross-modal summary signals (from earlier stages):
- Brand logo globally observed in sampled frames: ${brandLogoGloballyDetected === null ? 'unknown' : brandLogoGloballyDetected ? 'YES' : 'NO'}
- CTA globally observed in sampled frames: ${ctaGloballyDetected === null ? 'unknown' : ctaGloballyDetected ? 'YES' : 'NO'}
- Deterministic media checks: ${deterministicNotes.length ? deterministicNotes.join(' | ') : 'None flagged'}

Transcript:
${wrapUntrustedBlock('transcript', transcriptText)}

Visual Timeline Observations:
${wrapUntrustedBlock('visual_observations', visualSummary || '(None)')}

Caption Observations:
${wrapUntrustedBlock('caption_observations', captionSummary || '(None)')}

${formatRubricForPrompt(rubric)}

Report timestamps in GLOBAL video seconds (0.00 to ${videoDurationSec.toFixed(2)}). Only flag issues directly supported by the observations above.

Return valid JSON matching:
{
  "narrativeSummary": "2-3 sentence summary of the video's content and messaging",
  "violations": [
    {
      "guidelineId": "matching rule id or unmapped",
      "category": "restricted_claims|disclosure_compliance|cta_compliance|logo_placement|brand_safety|...",
      "title": "Concise issue title",
      "description": "Cross-modal reasoning citing observed evidence",
      "startTimeSec": 0.0,
      "endTimeSec": 2.0,
      "severity": "critical|high|medium|low",
      "confidenceLevel": "high|medium|low",
      "confidenceScore": 0.78,
      "evidenceType": "contextual",
      "evidenceDescription": "Specific cross-modal evidence",
      "evidenceExcerpt": "Optional quote/text",
      "recommendedCorrection": "Concrete actionable fix",
      "uncertaintyNote": "Optional note",
      "isObservedEvidence": true
    }
  ],
  "insufficientEvidenceNotes": ["Anything requiring human review or legal verification"]
}
`.trim();
}
