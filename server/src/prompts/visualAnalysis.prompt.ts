import type { ClientRubric } from '../schemas/rubric.schema.js';
import { formatRubricForPrompt, SHARED_SECURITY_PREAMBLE } from './index.js';

export function buildVisualAnalysisPrompt(params: {
  rubric: ClientRubric;
  chunkDurationSec: number;
  chunkIndex: number;
  chunkStartGlobalSec: number;
  isLastChunk: boolean;
  totalDurationSec: number;
  frameTimestampsLocal: number[];
}): string {
  const {
    rubric,
    chunkDurationSec,
    chunkIndex,
    chunkStartGlobalSec,
    isLastChunk,
    totalDurationSec,
    frameTimestampsLocal,
  } = params;

  const frameList = frameTimestampsLocal.map((t, i) => `Frame ${i + 1}: t=${t.toFixed(2)}s (global=${(chunkStartGlobalSec + t).toFixed(2)}s)`).join('\n');

  return `
${SHARED_SECURITY_PREAMBLE}

TASK: Perform Stage 3 VISUAL ANALYSIS on the ordered sequence of sampled video frames from chunk #${chunkIndex + 1}.
- Chunk duration: ${chunkDurationSec.toFixed(2)}s | Global video duration: ${totalDurationSec.toFixed(2)}s | Is final chunk: ${isLastChunk ? 'YES' : 'NO'}.
- Report ALL timestamps RELATIVE TO THIS CHUNK (0.00 to ${chunkDurationSec.toFixed(2)}s).
- Exact frame timestamps provided below:
${frameList}

INSTRUCTIONS:
1. Carefully inspect each frame for: visible brand logos, competitor logos/products, on-screen text/superimposed graphics, inappropriate imagery, brand color/typography cues, product appearance, call-to-action (CTA) screens, and visual quality issues (blur, clipping, unreadable text, cut-off safe zones).
2. Read exact visible text verbatim when legible. If text is too blurry to read, note uncertainty rather than guessing.
3. Do NOT claim a brand logo or CTA is missing globally unless this is the FINAL chunk (for end-screen CTAs) or you clearly note "Not observed in sampled frames of this chunk" in insufficientEvidenceNotes.
4. Set "brandLogoDetected": true/false/null and "ctaDetected": true/false/null based strictly on observable frames in this chunk.
5. Every violation MUST cite the specific frame timestamp(s) and exact observable visual evidence.

${formatRubricForPrompt(rubric, ['visual', 'contextual'])}

Return valid JSON matching:
{
  "observedEvents": [
    {
      "startTimeSec": 0.0,
      "endTimeSec": 2.0,
      "summary": "Brief objective scene description",
      "visibleText": ["Exact legible text"],
      "detectedLogosOrBrands": ["Observed brand/logo names"]
    }
  ],
  "brandLogoDetected": true,
  "ctaDetected": false,
  "ctaTimestamps": [{ "startTimeSec": 0.0, "endTimeSec": 2.0, "text": "Observed CTA text" }],
  "violations": [
    {
      "guidelineId": "matching rule id or unmapped",
      "category": "competitor_visibility|logo_placement|brand_safety|visual_quality|cta_compliance|restricted_claims|brand_consistency|...",
      "title": "Concise issue title",
      "description": "Why this visual observation violates the rubric rule",
      "startTimeSec": 0.0,
      "endTimeSec": 2.0,
      "severity": "critical|high|medium|low",
      "confidenceLevel": "high|medium|low",
      "confidenceScore": 0.85,
      "evidenceType": "visual",
      "evidenceDescription": "Concrete description citing exact frame time and visible element",
      "evidenceExcerpt": "Exact on-screen text if applicable",
      "recommendedCorrection": "Actionable edit recommendation",
      "uncertaintyNote": "Optional caveat (e.g., sampled at 2s intervals)",
      "isObservedEvidence": true
    }
  ],
  "insufficientEvidenceNotes": ["Any visual requirements not verifiable from sampled frames"]
}
`.trim();
}
