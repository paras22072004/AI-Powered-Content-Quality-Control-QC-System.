import { z } from 'zod';

export const RuleCategoryEnum = z.enum([
  'brand_safety',
  'competitor_visibility',
  'logo_placement',
  'audio_quality',
  'caption_accuracy',
  'inappropriate_language',
  'visual_quality',
  'cta_compliance',
  'restricted_claims',
  'brand_consistency',
  'disclosure_compliance',
  'custom',
]);

export type RuleCategory = z.infer<typeof RuleCategoryEnum>;

export const RULE_CATEGORY_LABELS: Record<RuleCategory, string> = {
  brand_safety: 'Brand Safety',
  competitor_visibility: 'Competitor Visibility',
  logo_placement: 'Logo Placement',
  audio_quality: 'Audio Quality',
  caption_accuracy: 'Caption Accuracy',
  inappropriate_language: 'Inappropriate Language',
  visual_quality: 'Visual Quality',
  cta_compliance: 'Call-to-Action Compliance',
  restricted_claims: 'Restricted Claims',
  brand_consistency: 'Brand Color & Typography',
  disclosure_compliance: 'Disclosure Compliance',
  custom: 'Custom Guideline',
};

export const SeverityEnum = z.enum(['critical', 'high', 'medium', 'low']);
export type Severity = z.infer<typeof SeverityEnum>;

export const ModalityEnum = z.enum(['visual', 'audio', 'caption', 'contextual', 'technical']);
export type Modality = z.infer<typeof ModalityEnum>;

export const RubricRuleSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(2).max(160),
  description: z.string().min(2).max(2000),
  category: RuleCategoryEnum.default('custom'),
  severity: SeverityEnum.default('medium'),
  mandatory: z.boolean().default(true),
  evaluationModalities: z.array(ModalityEnum).min(1).default(['visual', 'audio', 'contextual']),
  examples: z.array(z.string().max(400)).max(10).optional(),
  exceptions: z.string().max(600).optional(),
});

export type RubricRule = z.infer<typeof RubricRuleSchema>;

export const ClientRubricSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(2).max(160),
  clientName: z.string().max(120).default('Client'),
  description: z.string().max(2000).default(''),
  naturalLanguageGuidelines: z.string().max(15000).default(''),
  brandContext: z
    .object({
      brandName: z.string().max(120).optional(),
      competitors: z.array(z.string().max(100)).max(30).optional(),
      brandColors: z.array(z.string().max(40)).max(10).optional(),
      requiredCta: z.string().max(300).optional(),
      ctaWindowLastSeconds: z.number().min(1).max(120).optional(),
      restrictedTerms: z.array(z.string().max(100)).max(100).optional(),
    })
    .optional(),
  rules: z.array(RubricRuleSchema).max(100).default([]),
  createdAt: z.string().optional(),
});

export type ClientRubric = z.infer<typeof ClientRubricSchema>;

export const NormalizedGuidelineOutputSchema = z.object({
  rules: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      description: z.string(),
      category: RuleCategoryEnum,
      severity: SeverityEnum,
      mandatory: z.boolean(),
      evaluationModalities: z.array(ModalityEnum).min(1),
      exceptions: z.string().optional(),
    })
  ),
  extractedBrandContext: z
    .object({
      brandName: z.string().optional(),
      competitors: z.array(z.string()).optional(),
      requiredCta: z.string().optional(),
      restrictedTerms: z.array(z.string()).optional(),
    })
    .optional(),
  ambiguities: z.array(z.string()).default([]),
});

export type NormalizedGuidelineOutput = z.infer<typeof NormalizedGuidelineOutputSchema>;
