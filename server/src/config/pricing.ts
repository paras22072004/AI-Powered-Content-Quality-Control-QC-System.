/**
 * Model pricing catalog sourced from Google AI Studio / Gemini API docs
 * Verification date: 2026-12-30
 * Always verify current pricing at: https://ai.google.dev/gemini-api/docs/pricing
 */

export interface ModelPricing {
  modelId: string;
  displayName: string;
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
  cacheReadPerMillionUsd: number;
  notes: string;
  pricingVerifiedDate: string;
  sourceUrl: string;
}

export const MODEL_PRICING_CATALOG: Record<string, ModelPricing> = {
  'gemini-3.5-flash-lite': {
    modelId: 'gemini-3.5-flash-lite',
    displayName: 'Gemini 3.5 Flash-Lite',
    inputPerMillionUsd: 0.30,
    outputPerMillionUsd: 2.50,
    cacheReadPerMillionUsd: 0.03,
    notes: 'Default cost-efficient multimodal model (text, image, video, audio). Output includes thinking tokens if enabled.',
    pricingVerifiedDate: '2026-12-30',
    sourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
  },
  'gemini-3.8-flash': {
    modelId: 'gemini-3.8-flash',
    displayName: 'Gemini 3.8 Flash',
    inputPerMillionUsd: 0.75,
    outputPerMillionUsd: 3.75,
    cacheReadPerMillionUsd: 0.075,
    notes: 'Promo rate valid through 2026-12-31 ($1.50 input / $7.50 output standard starting 2027-01-01). Verify live pricing before production budgeting.',
    pricingVerifiedDate: '2026-12-30',
    sourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
  },
};

export function getModelPricing(modelId: string): ModelPricing | null {
  if (MODEL_PRICING_CATALOG[modelId]) {
    return MODEL_PRICING_CATALOG[modelId];
  }
  return null;
}

export const DEFAULT_ASSUMPTIONS = {
  // Calibrated from real live Gemini 3.5 Flash-Lite measurement (12 frames @ <=768px = ~14.9k prompt tokens incl. ~0.9k text)
  videoTokensPerFrameEstimate: 1100,
  audioTokensPerSecondEstimate: 32,
  promptOverheadTokensPerStage: 1100,
  outputTokensPerStage: 1000,
} as const;
