import os from 'node:os';
import type { AIProvider, GenerateOptions } from './ai-provider.js';
import { env } from '../../config/env.js';

export const EXPECTED_EMBEDDING_DIMENSION = 768;

export function computeOllamaNumCtx(
  system: string | undefined,
  prompt: string,
): number {
  const estimatedTokens = Math.ceil(
    ((system?.length ?? 0) + prompt.length) / 3.5,
  );
  return estimatedTokens > 2600 ? 8192 : 4096;
}

// Dynamically calculate optimal thread count once at module load to prevent CPU oversubscription.
// Zen 2 / Ryzen CPU with SMT performs worse when threads > physical cores.
const CPU_COUNT = os.cpus()?.length || 4;
const OPTIMAL_THREADS =
  CPU_COUNT >= 8 ? 4 : Math.max(1, CPU_COUNT <= 4 ? CPU_COUNT : CPU_COUNT - 1);

export function normalizeModelTag(tag: string): string {
  const trimmed = tag.trim().toLowerCase();
  return trimmed.includes(':') ? trimmed : `${trimmed}:latest`;
}

export function matchExactModel(
  requested: string,
  installed: string[],
): boolean {
  const reqNorm = normalizeModelTag(requested);
  return installed.some((inst) => normalizeModelTag(inst) === reqNorm);
}

export interface PreflightResult {
  available: boolean;
  error?: string;
  reason?:
    'SERVICE_UNREACHABLE' | 'MODEL_NOT_FOUND' | 'EMBEDDING_MODEL_NOT_FOUND';
  installedModels?: string[];
}

export class OllamaProvider implements AIProvider {
  readonly name = 'ollama' as const;

  constructor(
    private readonly baseUrl = env.OLLAMA_BASE_URL,
    private readonly defaultModel?: string,
  ) {}

  async generate(options: GenerateOptions): Promise<string> {
    const controller = new AbortController();
    const overallTimeoutMs = options.timeoutMs ?? env.OLLAMA_TIMEOUT_MS;
    const stallTimeoutMs = env.OLLAMA_STALL_TIMEOUT_MS;

    let stallTimer: NodeJS.Timeout | null = null;
    const resetStallTimer = () => {
      if (stallTimer) clearTimeout(stallTimer);
      stallTimer = setTimeout(() => {
        controller.abort(
          new Error(
            `Ollama generation stalled: no tokens received for ${stallTimeoutMs / 1000} seconds`,
          ),
        );
      }, stallTimeoutMs);
    };

    const overallTimer = setTimeout(() => {
      controller.abort(
        new Error(
          `Ollama generation timed out after ${overallTimeoutMs / 1000}s`,
        ),
      );
    }, overallTimeoutMs);

    resetStallTimer();

    try {
      const resolvedModel =
        options.model ||
        this.defaultModel ||
        env.OLLAMA_MODEL ||
        'mistral:latest';

      const response = await fetch(`${this.baseUrl}/api/generate`, {
        body: JSON.stringify({
          format: options.format,
          keep_alive: '30m',
          model: resolvedModel,
          options: {
            num_ctx: computeOllamaNumCtx(options.system, options.prompt),
            num_predict: options.maxTokens ?? 700,
            num_thread: OPTIMAL_THREADS,
            seed: options.seed ?? 42,
            stop: [
              '\n\n\n```',
              '<|end|>',
              '<|endoftext|>',
              '<|im_end|>',
              '</s>',
            ],
            temperature: options.temperature ?? 0.2,
          },
          prompt: options.prompt,
          stream: true,
          system: options.system,
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(
          `Ollama generation failed with HTTP ${response.status}`,
        );
      }

      if (!response.body) {
        throw new Error('Ollama generation response body is empty');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let accumulated = '';
      let buffer = '';

      const processLine = (rawLine: string) => {
        const trimmed = rawLine.trim();
        if (!trimmed) return;
        let parsed: {
          done?: boolean;
          error?: string;
          response?: string;
        };
        try {
          parsed = JSON.parse(trimmed) as {
            done?: boolean;
            error?: string;
            response?: string;
          };
        } catch {
          // Partial JSON line or malformed chunk, continue
          return;
        }
        if (parsed.error) {
          throw new Error(`Ollama streamed error: ${parsed.error}`);
        }
        if (parsed.response) {
          accumulated += parsed.response;
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        resetStallTimer();
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          processLine(line);
        }
      }

      // Flush any trailing multi-byte UTF-8 bytes remaining in decoder
      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const line of buffer.split('\n')) {
          processLine(line);
        }
      }

      return accumulated;
    } finally {
      if (stallTimer) clearTimeout(stallTimer);
      clearTimeout(overallTimer);
    }
  }

  async embed(text: string): Promise<number[] | null> {
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      env.OLLAMA_EMBEDDING_TIMEOUT_MS,
    );
    try {
      const response = await fetch(`${this.baseUrl}/api/embeddings`, {
        body: JSON.stringify({
          keep_alive: '30m',
          model: env.EMBEDDING_MODEL,
          prompt: text,
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        signal: controller.signal,
      });

      if (!response.ok) {
        return null;
      }

      const payload = (await response.json()) as { embedding?: number[] };
      if (
        !payload.embedding ||
        payload.embedding.length !== EXPECTED_EMBEDDING_DIMENSION
      ) {
        return null;
      }
      return payload.embedding;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  async checkPreflight(
    generationModel: string,
    embeddingModel?: string,
  ): Promise<PreflightResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`, {
        headers: { 'Content-Type': 'application/json' },
        method: 'GET',
        signal: controller.signal,
      });

      if (!response.ok) {
        return {
          available: false,
          error: `Ollama service at ${this.baseUrl} returned HTTP ${response.status}`,
          reason: 'SERVICE_UNREACHABLE',
        };
      }

      const payload = (await response.json()) as {
        models?: Array<{ name?: string }>;
      };
      const installedModels = (payload.models ?? [])
        .map((m) => m.name || '')
        .filter(Boolean);

      if (!matchExactModel(generationModel, installedModels)) {
        return {
          available: false,
          error: `Ollama generation model "${generationModel}" is not installed locally. Installed models: [${installedModels.join(', ') || 'none'}]. Please run 'ollama pull ${generationModel}' in your terminal.`,
          installedModels,
          reason: 'MODEL_NOT_FOUND',
        };
      }

      if (embeddingModel && !matchExactModel(embeddingModel, installedModels)) {
        return {
          available: false,
          error: `Ollama embedding model "${embeddingModel}" is not installed locally. Installed models: [${installedModels.join(', ') || 'none'}]. Please run 'ollama pull ${embeddingModel}' in your terminal.`,
          installedModels,
          reason: 'EMBEDDING_MODEL_NOT_FOUND',
        };
      }

      return { available: true, installedModels };
    } catch (err) {
      return {
        available: false,
        error: `Ollama service is not reachable at ${this.baseUrl}. Please verify that the Ollama desktop service is running (e.g. 'ollama serve'). (${err instanceof Error ? err.message : String(err)})`,
        reason: 'SERVICE_UNREACHABLE',
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}

export const defaultAIProvider = new OllamaProvider();
