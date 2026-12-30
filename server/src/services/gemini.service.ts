import { GoogleGenAI } from '@google/genai';
import fs from 'node:fs/promises';
import type { z } from 'zod';
import { env, hasGeminiKey } from '../config/env.js';
import { withRetry, withTimeout } from '../utils/retry.js';

export interface StageUsageRecord {
  stage: string;
  model: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
}

export class UsageTracker {
  public byStage: Record<string, StageUsageRecord> = {};
  public totalCalls = 0;
  public inputTokens = 0;
  public outputTokens = 0;

  record(stage: string, model: string, inputTokens: number, outputTokens: number): void {
    this.totalCalls += 1;
    this.inputTokens += inputTokens;
    this.outputTokens += outputTokens;
    if (!this.byStage[stage]) {
      this.byStage[stage] = { stage, model, calls: 0, inputTokens: 0, outputTokens: 0 };
    }
    this.byStage[stage].calls += 1;
    this.byStage[stage].inputTokens += inputTokens;
    this.byStage[stage].outputTokens += outputTokens;
  }
}

export interface MediaPart {
  filePath: string;
  mimeType: string;
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    const match = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (match?.[1]) return match[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export class GeminiService {
  private client: GoogleGenAI | null = null;

  private getClient(): GoogleGenAI {
    if (!hasGeminiKey()) {
      throw new Error(
        'GEMINI_API_KEY is not configured. Add a valid key to .env (or explicitly choose the Mock Demo provider for UI testing).'
      );
    }
    if (!this.client) {
      this.client = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    }
    return this.client;
  }

  async generateStructuredJson<T>(params: {
    stage: string;
    model?: string;
    prompt: string;
    media?: MediaPart[];
    schema: z.ZodType<T, z.ZodTypeDef, unknown>;
    usageTracker?: UsageTracker;
    signal?: AbortSignal;
    temperature?: number;
  }): Promise<T> {
    const ai = this.getClient();
    const model = params.model || env.GEMINI_MODEL;

    // Build inline parts for compact compressed media (frames & short audio chunks)
    const parts: Array<Record<string, unknown>> = [];
    if (params.media?.length) {
      for (const m of params.media) {
        const buffer = await fs.readFile(m.filePath);
        parts.push({
          inlineData: {
            mimeType: m.mimeType,
            data: buffer.toString('base64'),
          },
        });
      }
    }
    parts.push({ text: params.prompt });

    const execute = async (): Promise<string> => {
      if (params.signal?.aborted) {
        throw new Error('Job cancelled by user.');
      }

      const call = ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts: parts as never }],
        config: {
          responseMimeType: 'application/json',
          temperature: params.temperature ?? 0.1,
        },
      });

      const response = await withTimeout(call, env.API_TIMEOUT_MS, `Gemini ${params.stage}`);

      const usage = response.usageMetadata;
      const inTok = usage?.promptTokenCount ?? 0;
      const outTok = (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0);
      params.usageTracker?.record(params.stage, model, inTok, outTok);

      return response.text ?? '';
    };

    const rawText = await withRetry(execute, {
      maxRetries: env.MAX_RETRIES,
      baseDelayMs: env.RETRY_BASE_DELAY_MS,
      onRetry: (attempt, delayMs) => {
        console.warn(`[Gemini:${params.stage}] Transient error, retry #${attempt} in ${delayMs}ms`);
      },
    });

    // Attempt parse & Zod validation, with one graceful repair retry if JSON is malformed
    const parsed = this.tryParseAndValidate(rawText, params.schema);
    if (parsed.ok) return parsed.data;

    // Recovery retry asking the model strictly to repair malformed JSON
    if (params.signal?.aborted) {
      throw new Error('Job cancelled by user.');
    }
    const repairRaw = await withRetry(
      async () => {
        if (params.signal?.aborted) {
          throw new Error('Job cancelled by user.');
        }
        const call = ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `The previous JSON output failed validation with error:\n${parsed.error}\n\nPlease fix ONLY the formatting/schema issues and return valid JSON matching the original request without inventing new facts.\n\nOriginal output:\n${rawText.slice(0, 12000)}`,
                },
              ],
            },
          ],
          config: {
            responseMimeType: 'application/json',
            temperature: 0,
          },
        });
        const response = await withTimeout(call, env.API_TIMEOUT_MS, `Gemini ${params.stage} repair`);
        const usage = response.usageMetadata;
        params.usageTracker?.record(
          `${params.stage}_repair`,
          model,
          usage?.promptTokenCount ?? 0,
          (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0)
        );
        return response.text ?? '';
      },
      { maxRetries: 1, baseDelayMs: 800 }
    );

    const repaired = this.tryParseAndValidate(repairRaw, params.schema);
    if (repaired.ok) return repaired.data;

    throw new Error(`AI response for stage "${params.stage}" failed schema validation: ${repaired.error}`);
  }

  private tryParseAndValidate<T>(
    rawText: string,
    schema: z.ZodType<T, z.ZodTypeDef, unknown>
  ): { ok: true; data: T } | { ok: false; error: string } {
    try {
      const jsonText = extractJsonText(rawText);
      const obj = JSON.parse(jsonText);
      const result = schema.safeParse(obj);
      if (result.success) {
        return { ok: true, data: result.data };
      }
      return {
        ok: false,
        error: result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).slice(0, 8).join('; '),
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Invalid JSON syntax',
      };
    }
  }
}

export const geminiService = new GeminiService();
