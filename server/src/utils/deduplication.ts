import type { Severity } from '../schemas/rubric.schema.js';
import type { Violation } from '../schemas/violation.schema.js';
import { formatTimestampRange } from './timestamp.js';

const SEVERITY_RANK: Record<Severity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const VERIFICATION_RANK: Record<Violation['verificationStatus'], number> = {
  confirmed: 3,
  likely: 2,
  needs_review: 1,
};

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2)
  );
}

export function jaccardSimilarity(a: string, b: string): number {
  const setA = tokenize(a);
  const setB = tokenize(b);
  if (setA.size === 0 && setB.size === 0) return 1;
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function intervalsOverlapOrClose(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
  toleranceSec = 2.5
): boolean {
  return aStart <= bEnd + toleranceSec && bStart <= aEnd + toleranceSec;
}

/**
 * Merges duplicate or overlapping violations referencing the same guideline
 * or same category with high textual similarity, preserving strongest evidence.
 */
export function deduplicateViolations(violations: Violation[], toleranceSec = 2.5): Violation[] {
  if (violations.length <= 1) {
    return sortViolationsBySeverityAndTime(violations);
  }

  const sorted = [...violations].sort((a, b) => a.startTimeSec - b.startTimeSec);
  const merged: Violation[] = [];

  for (const candidate of sorted) {
    let matchedIndex = -1;

    for (let i = 0; i < merged.length; i += 1) {
      const existing = merged[i];
      const sameGuideline =
        existing.guidelineId === candidate.guidelineId && candidate.guidelineId !== 'unmapped';
      const sameCategory = existing.category === candidate.category;
      const closeInTime = intervalsOverlapOrClose(
        existing.startTimeSec,
        existing.endTimeSec,
        candidate.startTimeSec,
        candidate.endTimeSec,
        toleranceSec
      );

      if (!closeInTime) continue;

      const titleSim = jaccardSimilarity(existing.title, candidate.title);
      const descSim = jaccardSimilarity(existing.description, candidate.description);

      // Never collapse distinct deterministic technical findings with different titles
      // (e.g., black_frame vs frozen_frame on overlapping timelines)
      const distinctDeterministic =
        existing.isDeterministic &&
        candidate.isDeterministic &&
        existing.title.toLowerCase() !== candidate.title.toLowerCase();

      const isDuplicate =
        !distinctDeterministic &&
        ((sameGuideline && sameCategory && (titleSim >= 0.35 || descSim >= 0.35)) ||
          (sameCategory && titleSim >= 0.6) ||
          (sameGuideline && titleSim >= 0.45));

      if (isDuplicate) {
        matchedIndex = i;
        break;
      }
    }

    if (matchedIndex === -1) {
      merged.push({ ...candidate });
      continue;
    }

    const existing = merged[matchedIndex];
    const preferCandidateSeverity = SEVERITY_RANK[candidate.severity] > SEVERITY_RANK[existing.severity];
    const preferCandidateVerification =
      VERIFICATION_RANK[candidate.verificationStatus] > VERIFICATION_RANK[existing.verificationStatus];
    const preferCandidateConfidence = candidate.confidenceScore > existing.confidenceScore;

    // Preserve exact deterministic interval when merging a deterministic check with a broader AI note
    let startTimeSec: number;
    let endTimeSec: number;
    if (existing.isDeterministic && !candidate.isDeterministic) {
      startTimeSec = existing.startTimeSec;
      endTimeSec = existing.endTimeSec;
    } else if (!existing.isDeterministic && candidate.isDeterministic) {
      startTimeSec = candidate.startTimeSec;
      endTimeSec = candidate.endTimeSec;
    } else {
      startTimeSec = Number(Math.min(existing.startTimeSec, candidate.startTimeSec).toFixed(2));
      endTimeSec = Number(Math.max(existing.endTimeSec, candidate.endTimeSec).toFixed(2));
    }

    const mergedEvidence =
      existing.evidenceDescription === candidate.evidenceDescription
        ? existing.evidenceDescription
        : `${existing.evidenceDescription} | Also observed: ${candidate.evidenceDescription}`.slice(0, 1950);

    const sourceIds = new Set<string>([
      ...(existing.mergedFromIds ?? [existing.id]),
      ...(candidate.mergedFromIds ?? [candidate.id]),
    ]);

    merged[matchedIndex] = {
      ...existing,
      title: preferCandidateSeverity ? candidate.title : existing.title,
      severity: preferCandidateSeverity ? candidate.severity : existing.severity,
      verificationStatus: preferCandidateVerification
        ? candidate.verificationStatus
        : existing.verificationStatus,
      isDeterministic: existing.isDeterministic || candidate.isDeterministic,
      detectionMethod:
        existing.isDeterministic
          ? existing.detectionMethod
          : candidate.isDeterministic
          ? candidate.detectionMethod
          : existing.detectionMethod,
      confidenceScore: Number(
        (preferCandidateConfidence ? candidate.confidenceScore : existing.confidenceScore).toFixed(2)
      ),
      confidenceLevel: preferCandidateConfidence ? candidate.confidenceLevel : existing.confidenceLevel,
      startTimeSec,
      endTimeSec,
      timestampLabel: formatTimestampRange(startTimeSec, endTimeSec),
      evidenceDescription: mergedEvidence,
      evidenceExcerpt: existing.evidenceExcerpt || candidate.evidenceExcerpt,
      evidenceThumbnailUrl: existing.evidenceThumbnailUrl || candidate.evidenceThumbnailUrl,
      recommendedCorrection:
        candidate.recommendedCorrection.length > existing.recommendedCorrection.length
          ? candidate.recommendedCorrection
          : existing.recommendedCorrection,
      uncertaintyNote:
        existing.uncertaintyNote && candidate.uncertaintyNote
          ? `${existing.uncertaintyNote}; ${candidate.uncertaintyNote}`.slice(0, 780)
          : existing.uncertaintyNote || candidate.uncertaintyNote,
      mergedFromIds: Array.from(sourceIds),
    };
  }

  return sortViolationsBySeverityAndTime(merged);
}

export function sortViolationsBySeverityAndTime(violations: Violation[]): Violation[] {
  return [...violations].sort((a, b) => {
    const sevDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    if (sevDiff !== 0) return sevDiff;
    const verDiff = VERIFICATION_RANK[b.verificationStatus] - VERIFICATION_RANK[a.verificationStatus];
    if (verDiff !== 0) return verDiff;
    return a.startTimeSec - b.startTimeSec;
  });
}
