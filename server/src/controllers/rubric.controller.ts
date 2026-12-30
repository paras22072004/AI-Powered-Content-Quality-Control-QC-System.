import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { hasGeminiKey } from '../config/env.js';
import { NormalizedGuidelineOutputSchema } from '../schemas/rubric.schema.js';
import { buildGuidelineNormalizationPrompt } from '../prompts/guidelineNormalization.prompt.js';
import { geminiService } from '../services/gemini.service.js';
import { extractTextFromGuidelineFile, PRESET_RUBRICS } from '../services/rubric.service.js';

export function listPresets(_req: Request, res: Response): void {
  res.json({ presets: PRESET_RUBRICS });
}

export async function parseGuidelineUpload(req: Request, res: Response, next: NextFunction): Promise<void> {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'No guideline file uploaded under field "file".' });
    return;
  }
  try {
    const result = await extractTextFromGuidelineFile(file.buffer, file.originalname);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

const NormalizeReqSchema = z.object({
  rawText: z.string().min(5).max(15000),
  existingContext: z.string().max(2000).optional(),
});

export async function normalizeGuidelines(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = NormalizeReqSchema.parse(req.body);
    if (!hasGeminiKey()) {
      res.status(400).json({
        error: 'GEMINI_API_KEY is required for AI guideline normalization. You can still add rules manually or load a JSON/preset rubric.',
      });
      return;
    }

    const normalized = await geminiService.generateStructuredJson({
      stage: 'guideline_normalization',
      prompt: buildGuidelineNormalizationPrompt(parsed.rawText, parsed.existingContext),
      schema: NormalizedGuidelineOutputSchema,
    });
    res.json(normalized);
  } catch (err) {
    next(err);
  }
}
