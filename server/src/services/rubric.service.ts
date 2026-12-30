import type { ClientRubric } from '../schemas/rubric.schema.js';
import { ClientRubricSchema } from '../schemas/rubric.schema.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export const PRESET_RUBRICS: ClientRubric[] = [
  {
    id: 'preset-aura-ad',
    name: 'Brand Ad Campaign (AuraSpark Example)',
    clientName: 'AuraSpark Energy',
    description: 'Comprehensive commercial ad compliance rubric covering competitor visibility, logo presence, claims, language, captions, and CTA.',
    naturalLanguageGuidelines:
      'All campaign videos must clearly feature the AuraSpark brand identity, remain free of profanity or abusive language, avoid competitor product/logo exposure, provide accurate captions synchronized with dialogue, avoid unsubstantiated medical or absolute performance guarantees, and end with a clear call-to-action in the final 5 seconds.',
    brandContext: {
      brandName: 'AuraSpark',
      competitors: ['VoltMax', 'TurboFuel', 'ZestBolt'],
      brandColors: ['#5B6CF9', '#00D4AA'],
      requiredCta: 'Shop AuraSpark now at auraspark.example',
      ctaWindowLastSeconds: 5,
      restrictedTerms: ['cures', '100% guaranteed', 'scientifically proven to cure', 'doctor recommended miracle'],
    },
    rules: [
      {
        id: 'rule-no-competitor',
        title: 'No competitor logos or products',
        description: 'Videos must not display or endorse competitor logos, branding, or packaging (including VoltMax, TurboFuel, ZestBolt, or similar fictional/real rivals).',
        category: 'competitor_visibility',
        severity: 'critical',
        mandatory: true,
        evaluationModalities: ['visual', 'audio', 'contextual'],
      },
      {
        id: 'rule-no-abusive-lang',
        title: 'No abusive or inappropriate language',
        description: 'Spoken dialogue, on-screen text, and captions must not contain profanity, slurs, harassment, or abusive/offensive language.',
        category: 'inappropriate_language',
        severity: 'high',
        mandatory: true,
        evaluationModalities: ['audio', 'caption', 'visual'],
      },
      {
        id: 'rule-accurate-captions',
        title: 'Accurate synchronized captions required',
        description: 'Spoken dialogue must have accurate captions with no major missing segments (>3s of speech uncaptioned) or misleading word errors.',
        category: 'caption_accuracy',
        severity: 'high',
        mandatory: true,
        evaluationModalities: ['caption', 'audio'],
      },
      {
        id: 'rule-brand-logo',
        title: 'Brand logo must appear',
        description: 'The client brand logo or wordmark (AuraSpark) must be clearly visible at least once in the video.',
        category: 'logo_placement',
        severity: 'high',
        mandatory: true,
        evaluationModalities: ['visual', 'contextual'],
      },
      {
        id: 'rule-end-cta',
        title: 'Call-to-action must appear near the end',
        description: 'A legible visual or spoken call-to-action (e.g., Shop now, Learn more, visit website) must appear within the final 5 seconds of the video.',
        category: 'cta_compliance',
        severity: 'high',
        mandatory: true,
        evaluationModalities: ['visual', 'audio', 'contextual'],
      },
      {
        id: 'rule-no-unsupported-claims',
        title: 'No unsupported product claims',
        description: 'Do not make unsubstantiated health, medical, miracle, or absolute guarantee claims (e.g., "100% guaranteed", "cures fatigue permanently") without supporting disclosure.',
        category: 'restricted_claims',
        severity: 'critical',
        mandatory: true,
        evaluationModalities: ['audio', 'visual', 'caption', 'contextual'],
      },
      {
        id: 'rule-audio-quality',
        title: 'Clear audio with no prolonged unintended silence',
        description: 'Audio must be intelligible without prolonged unintended dead air (>2.5s) or severe distortion.',
        category: 'audio_quality',
        severity: 'medium',
        mandatory: false,
        evaluationModalities: ['audio', 'technical'],
      },
    ],
  },
  {
    id: 'preset-social-campaign',
    name: 'Social Media Short-Form (Reels / TikTok / Shorts)',
    clientName: 'Social Client',
    description: 'Fast-paced social campaign checklist focused on brand safety, hook clarity, captions, disclosures, and mobile readability.',
    naturalLanguageGuidelines:
      'Short-form vertical or square videos must follow FTC-style ad disclosures when sponsored, stay brand safe, feature readable burned-in captions, and include an engagement or link CTA before the video ends.',
    brandContext: {
      requiredCta: 'Tap the link in bio / Shop now',
      ctaWindowLastSeconds: 5,
    },
    rules: [
      {
        id: 'soc-brand-safety',
        title: 'Brand safety compliance',
        description: 'No dangerous stunts, hate speech, explicit violence, or adult imagery.',
        category: 'brand_safety',
        severity: 'critical',
        mandatory: true,
        evaluationModalities: ['visual', 'audio', 'contextual'],
      },
      {
        id: 'soc-disclosure',
        title: 'Sponsored / #Ad disclosure',
        description: 'Paid partnerships or promotional endorsements should display a clear #ad, #sponsored, or Paid Partnership disclosure.',
        category: 'disclosure_compliance',
        severity: 'high',
        mandatory: true,
        evaluationModalities: ['visual', 'audio', 'caption', 'contextual'],
      },
      {
        id: 'soc-captions',
        title: 'Accessible captions for sound-off viewing',
        description: 'All key spoken points must appear as legible captions for silent mobile viewing.',
        category: 'caption_accuracy',
        severity: 'medium',
        mandatory: true,
        evaluationModalities: ['caption', 'visual', 'audio'],
      },
      {
        id: 'soc-cta',
        title: 'Closing engagement or link CTA',
        description: 'End the reel with a clear call-to-action directing viewers to click, learn more, or follow.',
        category: 'cta_compliance',
        severity: 'medium',
        mandatory: true,
        evaluationModalities: ['visual', 'audio', 'contextual'],
      },
    ],
  },
  {
    id: 'preset-branded-content',
    name: 'Branded Content & Visual QA',
    clientName: 'Enterprise Brand',
    description: 'Production QA rubric emphasizing visual polish, logo safety, brand consistency, and technical integrity.',
    naturalLanguageGuidelines:
      'Ensure production quality meets broadcast/paid-social standards: no unintended black frames, frozen footage, audio dropouts, unreadable low-contrast text, or off-brand styling.',
    rules: [
      {
        id: 'brd-visual-quality',
        title: 'Broadcast visual quality',
        description: 'Avoid unintended black frames, frozen video segments, severe compression artifacts, or illegible text.',
        category: 'visual_quality',
        severity: 'high',
        mandatory: true,
        evaluationModalities: ['visual', 'technical'],
      },
      {
        id: 'brd-logo',
        title: 'Correct logo visibility',
        description: 'Client logo should be clear, uncropped, and visible without competing marks.',
        category: 'logo_placement',
        severity: 'high',
        mandatory: true,
        evaluationModalities: ['visual', 'contextual'],
      },
      {
        id: 'brd-consistency',
        title: 'Brand color & typography consistency',
        description: 'On-screen overlays and typography should stay consistent with the brand palette and tone.',
        category: 'brand_consistency',
        severity: 'low',
        mandatory: false,
        evaluationModalities: ['visual', 'contextual'],
      },
      {
        id: 'brd-audio',
        title: 'Clean balanced audio track',
        description: 'No missing audio stream, extended dead air, or distracting noise floor issues.',
        category: 'audio_quality',
        severity: 'medium',
        mandatory: true,
        evaluationModalities: ['audio', 'technical'],
      },
    ],
  },
];

export async function extractTextFromGuidelineFile(
  buffer: Buffer,
  originalName: string
): Promise<{ text: string; parsedRubric?: ClientRubric; fileType: 'txt' | 'json' | 'pdf' }> {
  const lower = originalName.toLowerCase();

  if (lower.endsWith('.json')) {
    const raw = buffer.toString('utf8');
    const json = JSON.parse(raw);
    const validated = ClientRubricSchema.safeParse(json);
    if (validated.success) {
      return {
        text: validated.data.naturalLanguageGuidelines || JSON.stringify(validated.data.rules, null, 2),
        parsedRubric: validated.data,
        fileType: 'json',
      };
    }
    return { text: JSON.stringify(json, null, 2), fileType: 'json' };
  }

  if (lower.endsWith('.pdf')) {
    // Use internal entrypoint to avoid pdf-parse's debug sample read bug in ESM
    const pdfParse = require('pdf-parse/lib/pdf-parse.js') as (buf: Buffer) => Promise<{ text: string }>;
    const parsed = await pdfParse(buffer);
    return { text: (parsed.text || '').trim(), fileType: 'pdf' };
  }

  return { text: buffer.toString('utf8').trim(), fileType: 'txt' };
}
