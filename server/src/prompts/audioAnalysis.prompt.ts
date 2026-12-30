import type { ClientRubric } from '../schemas/rubric.schema.js';
import { formatRubricForPrompt, SHARED_SECURITY_PREAMBLE } from './index.js';

export function buildAudioAnalysisPrompt(params: {
  rubric: ClientRubric;
  chunkDurationSec: number;
  chunkIndex: number;
  chunkStartGlobalSec: number;
}): string {
  const { rubric, chunkDurationSec, chunkIndex, chunkStartGlobalSec } = params;
  return `
${SHARED_SECURITY_PREAMBLE}

TASK: Perform Stage 2 AUDIO & SPEECH ANALYSIS on this audio chunk (chunk #${chunkIndex + 1}).
- Chunk duration: ${chunkDurationSec.toFixed(2)} seconds.
- Global offset of this chunk: ${chunkStartGlobalSec.toFixed(2)} seconds.
- Report ALL timestamps RELATIVE TO THIS CHUNK (0.00 to ${chunkDurationSec.toFixed(2)} seconds). The backend will add the global offset.

INSTRUCTIONS:
1. Transcribe spoken dialogue accurately with segment-level timestamps.
2. Mark segments where audio is garbled, noisy, or unclear with "isUnclear": true and "confidence": "low". NEVER invent words you cannot clearly hear.
3. Evaluate ONLY against the client rubric below for: abusive/inappropriate language, restricted claims, missing required spoken disclosures/CTA, brand/competitor mentions, and audio quality issues.
4. Clearly distinguish confirmed transcription from low-confidence observations and potential violations.
5. Set "isObservedEvidence": true only when directly heard in the audio. If audio contains no speech, set "transcriptStatus": "no_speech".

${formatRubricForPrompt(rubric, ['audio', 'contextual'])}

Return valid JSON matching:
{
  "transcriptStatus": "confirmed|partial|low_confidence|no_speech|not_available",
  "transcriptSegments": [
    { "startTimeSec": 0.0, "endTimeSec": 3.5, "text": "...", "confidence": "high|medium|low", "isUnclear": false, "speaker": "Speaker 1" }
  ],
  "audioQualityNotes": ["e.g. background hum around 00:05"],
  "violations": [
    {
      "guidelineId": "matching rule id or unmapped",
      "category": "inappropriate_language|restricted_claims|audio_quality|cta_compliance|...",
      "title": "Concise issue title",
      "description": "Why this violates the rubric rule",
      "startTimeSec": 0.0,
      "endTimeSec": 2.0,
      "severity": "critical|high|medium|low",
      "confidenceLevel": "high|medium|low",
      "confidenceScore": 0.85,
      "evidenceType": "audio",
      "evidenceDescription": "Exact description of heard audio/dialogue",
      "evidenceExcerpt": "Exact quoted phrase heard",
      "recommendedCorrection": "Concrete fix (e.g., mute, re-record, add disclaimer)",
      "uncertaintyNote": "Optional uncertainty caveat",
      "isObservedEvidence": true
    }
  ],
  "insufficientEvidenceNotes": ["Any checks that could not be verified from audio alone"]
}
`.trim();
}
