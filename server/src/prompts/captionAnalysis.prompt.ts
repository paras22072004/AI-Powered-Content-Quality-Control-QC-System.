import type { ClientRubric } from '../schemas/rubric.schema.js';
import type { TranscriptSegment } from '../schemas/violation.schema.js';
import { formatRubricForPrompt, SHARED_SECURITY_PREAMBLE } from './index.js';
import { wrapUntrustedBlock } from '../utils/sanitizer.js';

export function buildCaptionAnalysisPrompt(params: {
  rubric: ClientRubric;
  transcriptSegments: TranscriptSegment[];
  subtitleText: string | null;
  subtitleSource: 'none' | 'embedded' | 'uploaded_srt' | 'uploaded_vtt' | 'on_screen_ocr';
  videoDurationSec: number;
  hasFramesAttached: boolean;
}): string {
  const { rubric, transcriptSegments, subtitleText, subtitleSource, videoDurationSec, hasFramesAttached } = params;

  const transcriptBlock = transcriptSegments.length
    ? transcriptSegments
        .map((s) => `[${s.startTimeSec.toFixed(1)}s - ${s.endTimeSec.toFixed(1)}s] (${s.confidence}${s.isUnclear ? ', unclear' : ''}): ${s.text}`)
        .join('\n')
    : '(No confirmed spoken transcript available.)';

  return `
${SHARED_SECURITY_PREAMBLE}

TASK: Perform Stage 4 CAPTION & SUBTITLE VERIFICATION across the video (duration: ${videoDurationSec.toFixed(2)}s).
- Subtitle track source: ${subtitleSource}
- Representative frames attached for burned-in caption OCR check: ${hasFramesAttached ? 'YES' : 'NO'}

INSTRUCTIONS:
1. If an external/embedded subtitle track is provided below, compare it against the spoken transcript for: missing caption segments during speech, inaccurate/mistranscribed words, timing drift, and readability/length issues.
2. If no subtitle track is provided, inspect any attached frames for burned-in/on-screen captions and extract them with approximate timestamps.
3. CRITICAL: If captions cannot be reliably extracted or verified (e.g., no transcript, unclear audio, no subtitle file, tiny blurry text), set "captionVerificationStatus": "not_verifiable" or "partially_verifiable" and explain why in "insufficientEvidenceNotes". DO NOT invent caption violations.
4. Report timestamps in GLOBAL video seconds (0.00 to ${videoDurationSec.toFixed(2)}).

Spoken Transcript:
${wrapUntrustedBlock('transcript', transcriptBlock)}

Subtitle Track (${subtitleSource}):
${wrapUntrustedBlock('subtitles', subtitleText ?? '(None supplied or embedded)')}

${formatRubricForPrompt(rubric, ['caption', 'audio', 'visual'])}

Return valid JSON matching:
{
  "captionVerificationStatus": "verified|partially_verifiable|not_verifiable|no_captions_found",
  "extractedOnScreenCaptions": [
    { "startTimeSec": 0.0, "endTimeSec": 2.0, "text": "..." }
  ],
  "violations": [
    {
      "guidelineId": "matching rule id or unmapped",
      "category": "caption_accuracy",
      "title": "Concise caption issue title",
      "description": "Specific mismatch, gap, or timing defect",
      "startTimeSec": 0.0,
      "endTimeSec": 2.0,
      "severity": "critical|high|medium|low",
      "confidenceLevel": "high|medium|low",
      "confidenceScore": 0.8,
      "evidenceType": "caption",
      "evidenceDescription": "Comparison of spoken phrase vs caption text",
      "evidenceExcerpt": "Observed caption or missing segment quote",
      "recommendedCorrection": "Concrete subtitle fix",
      "uncertaintyNote": "Optional uncertainty note",
      "isObservedEvidence": true
    }
  ],
  "insufficientEvidenceNotes": ["Any caption limitations"]
}
`.trim();
}
