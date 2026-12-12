import type { AIProvider, GenerateOptions } from './ai-provider.js';
import { env } from '../../config/env.js';

const FALLBACK_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.0-flash-lite',
  'gemini-2.0-flash',
];

const RETRYABLE_STATUSES = new Set([404, 429, 503]);

export class GeminiProvider implements AIProvider {
  readonly name = 'gemini' as const;

  private readonly apiKey: string | undefined;
  private readonly defaultModel: string;

  constructor(
    apiKey: string | undefined = env.GEMINI_API_KEY,
    defaultModel: string = env.GEMINI_MODEL || 'gemini-flash-lite-latest',
  ) {
    this.apiKey = apiKey ? apiKey.trim() : undefined;
    this.defaultModel = defaultModel;
  }

  async generate(options: GenerateOptions): Promise<string> {
    if (!this.apiKey) {
      throw new Error(
        'GEMINI_API_KEY is not configured in backend environment (.env). Please provide a valid Google Gemini API key.',
      );
    }

    const requestedModel = options.model || this.defaultModel;
    const candidateModels = Array.from(
      new Set([requestedModel, ...FALLBACK_MODELS]),
    );

    let lastError: Error | null = null;

    for (const model of candidateModels) {
      const controller = new AbortController();
      const timeout = setTimeout(
        () => controller.abort(),
        options.timeoutMs ?? 25000,
      );

      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
        const generationConfig: Record<string, unknown> = {
          responseMimeType:
            options.format === 'json' ? 'application/json' : undefined,
          temperature: options.temperature ?? 0.2,
        };
        if (typeof options.maxTokens === 'number') {
          generationConfig.maxOutputTokens = options.maxTokens;
        }

        const response = await fetch(url, {
          body: JSON.stringify({
            contents: [
              {
                parts: [{ text: options.prompt }],
              },
            ],
            generationConfig,
            systemInstruction: options.system
              ? {
                  parts: [{ text: options.system }],
                }
              : undefined,
          }),
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': this.apiKey,
          },
          method: 'POST',
          signal: controller.signal,
        });

        if (RETRYABLE_STATUSES.has(response.status)) {
          const errBody = await response.text().catch(() => '');
          console.warn(
            `[GeminiProvider] Model ${model} returned HTTP ${response.status}. Trying next fallback... Details: ${errBody.slice(0, 150)}`,
          );
          if (response.status === 429) {
            await new Promise((resolve) => setTimeout(resolve, 2500));
          }
          lastError = new Error(
            `Gemini model ${model} unavailable (HTTP ${response.status}): ${errBody.slice(0, 150)}`,
          );
          continue;
        }

        if (!response.ok) {
          const errBody = await response.text().catch(() => '');
          throw new Error(
            `Gemini API failed with HTTP ${response.status}: ${errBody.slice(0, 200)}`,
          );
        }

        const payload = (await response.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{ text?: string }>;
            };
          }>;
        };

        const generatedText =
          payload.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!generatedText) {
          throw new Error('Gemini API returned an empty response candidate.');
        }

        return generatedText;
      } catch (err: unknown) {
        // Never retry non-retryable HTTP errors (400/401/403) or timeouts across all fallback models
        throw err instanceof Error ? err : new Error(String(err));
      } finally {
        clearTimeout(timeout);
      }
    }

    throw lastError ?? new Error('All Gemini candidate models failed.');
  }

  async embed(text: string): Promise<number[] | null> {
    if (!this.apiKey) {
      throw new Error(
        'GEMINI_API_KEY is not configured for GeminiProvider.embed',
      );
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const url =
        'https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent';
      const response = await fetch(url, {
        body: JSON.stringify({
          content: {
            parts: [{ text }],
          },
          model: 'models/text-embedding-004',
        }),
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        method: 'POST',
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Gemini embedding returned HTTP ${response.status}`);
      }

      const payload = (await response.json()) as {
        embedding?: { values?: number[] };
      };
      if (!payload.embedding?.values) {
        throw new Error('Gemini API returned no embedding values');
      }
      return payload.embedding.values;
    } catch (err) {
      throw new Error(
        `Gemini embedding generation failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}

export const defaultGeminiProvider = new GeminiProvider();
