import { DEFAULT_ASSUMPTIONS, getModelPricing } from '../config/pricing.js';
import { planVideoChunks, computeAdaptiveFrameInterval } from './chunking.js';

export interface CostEstimate {
  model: string;
  durationSec: number;
  chunkCount: number;
  estimatedFrames: number;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  estimatedCostUsd: number | null;
  pricingVerifiedDate: string | null;
  assumptions: string;
}

export function estimateAnalysisCost(params: {
  model: string;
  durationSec: number;
  chunkDurationSec: number;
  chunkOverlapSec: number;
  frameIntervalSec: number;
  maxFramesPerChunk: number;
  hasAudio: boolean;
  enableCaptionAnalysis: boolean;
  enableContextualAnalysis: boolean;
}): CostEstimate {
  const chunks = planVideoChunks(params.durationSec, params.chunkDurationSec, params.chunkOverlapSec);
  const totalFrames = chunks.reduce((sum, chunk) => {
    const plan = computeAdaptiveFrameInterval(
      chunk.durationSec,
      params.frameIntervalSec,
      params.maxFramesPerChunk
    );
    return sum + plan.estimatedFrames;
  }, 0);

  const audioTokens = params.hasAudio
    ? Math.ceil(params.durationSec * DEFAULT_ASSUMPTIONS.audioTokensPerSecondEstimate)
    : 0;
  const visualTokens = totalFrames * DEFAULT_ASSUMPTIONS.videoTokensPerFrameEstimate;

  const stageCount =
    1 + // visual
    (params.hasAudio ? 1 : 0) +
    (params.enableCaptionAnalysis ? 1 : 0) +
    (params.enableContextualAnalysis ? 1 : 0);

  const estimatedInputTokens =
    audioTokens +
    visualTokens +
    chunks.length * stageCount * DEFAULT_ASSUMPTIONS.promptOverheadTokensPerStage;
  const estimatedOutputTokens = chunks.length * stageCount * DEFAULT_ASSUMPTIONS.outputTokensPerStage;

  const pricing = getModelPricing(params.model);
  const estimatedCostUsd = pricing
    ? Number(
        (
          (estimatedInputTokens / 1_000_000) * pricing.inputPerMillionUsd +
          (estimatedOutputTokens / 1_000_000) * pricing.outputPerMillionUsd
        ).toFixed(5)
      )
    : null;

  return {
    model: params.model,
    durationSec: params.durationSec,
    chunkCount: chunks.length,
    estimatedFrames: totalFrames,
    estimatedInputTokens,
    estimatedOutputTokens,
    estimatedCostUsd,
    pricingVerifiedDate: pricing?.pricingVerifiedDate ?? null,
    assumptions:
      `Estimated using ~${DEFAULT_ASSUMPTIONS.videoTokensPerFrameEstimate} tok/frame, ` +
      `~${DEFAULT_ASSUMPTIONS.audioTokensPerSecondEstimate} tok/sec audio, ` +
      `and ${DEFAULT_ASSUMPTIONS.promptOverheadTokensPerStage} overhead tok/stage. Actual cost is measured from API usageMetadata.`,
  };
}

export function calculateActualCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number
): number | null {
  const pricing = getModelPricing(model);
  if (!pricing) return null;
  return Number(
    (
      (inputTokens / 1_000_000) * pricing.inputPerMillionUsd +
      (outputTokens / 1_000_000) * pricing.outputPerMillionUsd
    ).toFixed(6)
  );
}
