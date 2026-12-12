import zlib from 'node:zlib';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { getAIProvider } from '../src/ai/providers/ai-provider.js';
import { GeminiProvider } from '../src/ai/providers/gemini-provider.js';
import { GroqProvider } from '../src/ai/providers/groq-provider.js';
import { OllamaProvider } from '../src/ai/providers/ollama-provider.js';
import { safeParseJson } from '../src/lib/json-utils.js';
import { resolveDefaultModel } from '../src/lib/route-helpers.js';
import {
  decodeXmlEntities,
  extractPagesFromPptx,
} from '../src/services/office-extractor.js';
import {
  analyzePyqPattern,
  clearPyqPatternCache,
  getCachedPyqPattern,
  invalidatePyqCache,
  normalizePercentages,
  parsePyqHeuristically,
  setCachedPyqPattern,
} from '../src/services/pyq-analyzer.js';
import {
  buildGenerationPlan,
  normalizeSynthesizedQuestion,
  type PlanTarget,
} from '../src/services/question-generator.js';
import { chunkPages } from '../src/services/resource-processor.js';

function crc32(buf: Buffer): number {
  let crc = ~0;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i]!;
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return ~crc >>> 0;
}

function createZipBuffer(
  files: { filename: string; content: string }[],
): Buffer {
  const localChunks: Buffer[] = [];
  const cdChunks: Buffer[] = [];
  let currentOffset = 0;

  for (const file of files) {
    const rawContent = Buffer.from(file.content, 'utf-8');
    const compressed = zlib.deflateRawSync(rawContent);
    const checksum = crc32(rawContent);
    const filenameBuf = Buffer.from(file.filename, 'utf-8');

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt32LE(0, 10);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(rawContent.length, 22);
    localHeader.writeUInt16LE(filenameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const localEntry = Buffer.concat([localHeader, filenameBuf, compressed]);
    localChunks.push(localEntry);

    const cdHeader = Buffer.alloc(46);
    cdHeader.writeUInt32LE(0x02014b50, 0);
    cdHeader.writeUInt16LE(20, 4);
    cdHeader.writeUInt16LE(20, 6);
    cdHeader.writeUInt16LE(0, 8);
    cdHeader.writeUInt16LE(8, 10);
    cdHeader.writeUInt32LE(0, 12);
    cdHeader.writeUInt32LE(checksum, 16);
    cdHeader.writeUInt32LE(compressed.length, 20);
    cdHeader.writeUInt32LE(rawContent.length, 24);
    cdHeader.writeUInt16LE(filenameBuf.length, 28);
    cdHeader.writeUInt16LE(0, 30);
    cdHeader.writeUInt16LE(0, 32);
    cdHeader.writeUInt16LE(0, 34);
    cdHeader.writeUInt16LE(0, 36);
    cdHeader.writeUInt32LE(0, 38);
    cdHeader.writeUInt32LE(currentOffset, 42);

    cdChunks.push(Buffer.concat([cdHeader, filenameBuf]));
    currentOffset += localEntry.length;
  }

  const allLocal = Buffer.concat(localChunks);
  const allCd = Buffer.concat(cdChunks);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(allCd.length, 12);
  eocd.writeUInt32LE(allLocal.length, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([allLocal, allCd, eocd]);
}

describe('Backend Hardening & Bug-Fix Regression Suite', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearPyqPatternCache();
  });

  describe('CORS tightening & malformed JSON error handling', () => {
    it('rejects spoofed localhost subdomain origins like evil-localhost.com', async () => {
      const response = await request(createApp())
        .get('/api/v1/health')
        .set('Origin', 'https://evil-localhost.com');

      expect(response.status).toBe(403);
      expect(response.body.error?.code).toBe('FORBIDDEN');
    });

    it('allows genuine localhost origins', async () => {
      const response = await request(createApp())
        .get('/api/v1/health')
        .set('Origin', 'http://localhost:5173');

      expect(response.status).toBe(200);
      expect(response.headers['access-control-allow-origin']).toBe(
        'http://localhost:5173',
      );
    });

    it('returns 400 VALIDATION_ERROR on malformed JSON request body', async () => {
      const response = await request(createApp())
        .post('/api/v1/projects')
        .set('Content-Type', 'application/json')
        .send('{"name": invalid-json}');

      expect(response.status).toBe(400);
      expect(response.body.error?.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('AI Providers hardening', () => {
    it('forwards constructor defaultModel on OllamaProvider via getAIProvider', async () => {
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(
            encoder.encode('{"response":"{\\"ok\\":true}","done":true}\n'),
          );
          controller.close();
        },
      });
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response(stream, { status: 200 }));

      const provider = getAIProvider('ollama', 'qwen2.5:7b');
      const output = await provider.generate({ prompt: 'test' });

      expect(output).toBe('{"ok":true}');
      const sentBody = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body));
      expect(sentBody.model).toBe('qwen2.5:7b');
    });

    it('throws when Ollama NDJSON stream returns an error object', async () => {
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(
            encoder.encode('{"error":"model runner crashed"}\n'),
          );
          controller.close();
        },
      });
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(stream, { status: 200 }),
      );

      const ollama = new OllamaProvider(
        'http://127.0.0.1:11434',
        'mistral:latest',
      );
      await expect(ollama.generate({ prompt: 'test' })).rejects.toThrow(
        /model runner crashed/i,
      );
    });

    it('sends Gemini API key in x-goog-api-key header and does not retry 401 across fallback models', async () => {
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }));

      const gemini = new GeminiProvider(
        'secret-gemini-key',
        'gemini-2.5-flash',
      );
      await expect(
        gemini.generate({ maxTokens: 512, prompt: 'hello' }),
      ).rejects.toThrow(/HTTP 401/i);

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const calledUrl = String(fetchSpy.mock.calls[0]?.[0]);
      const headers = fetchSpy.mock.calls[0]?.[1]?.headers as Record<
        string,
        string
      >;
      const body = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body));
      expect(calledUrl).not.toContain('secret-gemini-key');
      expect(headers['x-goog-api-key']).toBe('secret-gemini-key');
      expect(body.generationConfig.maxOutputTokens).toBe(512);
    });

    it('forwards max_tokens and seed on GroqProvider and does not retry 401', async () => {
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(
          new Response('Invalid API key', { status: 401 }),
        );

      const groq = new GroqProvider(
        'secret-groq-key',
        'llama-3.3-70b-versatile',
      );
      await expect(
        groq.generate({ maxTokens: 600, prompt: 'hello', seed: 99 }),
      ).rejects.toThrow(/HTTP 401/i);

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const body = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body));
      expect(body.max_tokens).toBe(600);
      expect(body.seed).toBe(99);
    });

    it('resolveDefaultModel resolves Groq default instead of mistral:latest', () => {
      expect(resolveDefaultModel('groq')).not.toBe('mistral:latest');
      expect(resolveDefaultModel('groq', 'llama3')).not.toBe('llama3');
      expect(resolveDefaultModel('groq', 'mixtral-8x7b')).toBe('mixtral-8x7b');
    });
  });

  describe('safeParseJson LIFO stack & escaped backslash handling', () => {
    it('repairs truncated nested array/object delimiters in proper LIFO order', () => {
      const truncated =
        '{"stem":"Explain Raft consensus.","options":[{"option_text":"Quorum vote","is_correct":true';
      const parsed = safeParseJson(truncated);
      expect(parsed).toEqual({
        options: [{ is_correct: true, option_text: 'Quorum vote' }],
        stem: 'Explain Raft consensus.',
      });
    });

    it('handles escaped backslashes immediately preceding closing quotes', () => {
      const truncated = '{"stem":"Windows path C:\\\\","answer":"ok"';
      const parsed = safeParseJson(truncated);
      expect(parsed).toEqual({
        answer: 'ok',
        stem: 'Windows path C:\\',
      });
    });
  });

  describe('PYQ analyzer security & normalization', () => {
    it('isolates cached PYQ patterns by projectId and verifies ownership before returning cache', async () => {
      const resourceId = '00000000-0000-0000-0000-000000000099';
      const pattern = parsePyqHeuristically(
        '1. Define deadlock. [2 marks]',
        resourceId,
        'SecretExam.pdf',
      );
      setCachedPyqPattern(resourceId, pattern, 'project-A');

      expect(getCachedPyqPattern(resourceId, 'project-A')).toBeDefined();
      expect(getCachedPyqPattern(resourceId, 'project-B')).toBeUndefined();

      const mockClient = {
        from: () => ({
          eq: vi.fn().mockReturnThis(),
          is: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          select: vi.fn().mockReturnThis(),
        }),
      } as unknown as import('@supabase/supabase-js').SupabaseClient;

      await expect(
        analyzePyqPattern({
          client: mockClient,
          projectId: 'project-B',
          resourceId,
        }),
      ).rejects.toThrow(/Resource not found/i);

      invalidatePyqCache('project-A', resourceId);
      expect(getCachedPyqPattern(resourceId, 'project-A')).toBeUndefined();
    });

    it('normalizePercentages always sums to exactly 100 and fills missing default keys', () => {
      const defaults = {
        analyze: 30,
        apply: 25,
        create: 5,
        evaluate: 15,
        remember: 10,
        understand: 15,
      };
      const normalized = normalizePercentages(
        { analyze: 1, apply: 1, evaluate: 1 },
        defaults,
      );
      expect(Object.keys(normalized).sort()).toEqual(
        Object.keys(defaults).sort(),
      );
      const sum = Object.values(normalized).reduce((a, b) => a + b, 0);
      expect(sum).toBe(100);
      expect(normalized.remember).toBe(0);
    });
  });

  describe('Office extractor XML entities & blank slide filtering', () => {
    it('decodes named and numeric XML entities', () => {
      expect(
        decodeXmlEntities('A &amp; B &lt; C &gt; &quot;D&quot; &#x2014; &#65;'),
      ).toBe('A & B < C > "D" — A');
    });

    it('skips completely blank slides instead of emitting empty [Slide N] pages', () => {
      const blankSlideXml =
        '<p:spTree xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:p></a:p></p:spTree>';
      const contentSlideXml =
        '<p:spTree xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:p><a:r><a:t>TCP &amp; UDP</a:t></a:r></a:p></p:spTree>';

      const pptx = createZipBuffer([
        { content: blankSlideXml, filename: 'ppt/slides/slide1.xml' },
        { content: contentSlideXml, filename: 'ppt/slides/slide2.xml' },
      ]);

      const result = extractPagesFromPptx(pptx);
      expect(result.totalPages).toBe(2);
      expect(result.pages).toHaveLength(1);
      expect(result.pages[0]?.pageNumber).toBe(2);
      expect(result.pages[0]?.text).toContain('TCP & UDP');
    });
  });

  describe('Chunker overlap guard & Generation planner / normalizer fixes', () => {
    it('guards chunkPages against overlapChars >= targetChunkChars without infinite loop', () => {
      const chunks = chunkPages(
        [{ pageNumber: 1, text: 'A'.repeat(250) }],
        100,
        150,
      );
      expect(chunks.length).toBeGreaterThan(1);
      expect(chunks.length).toBeLessThan(300);
    });

    it('honors topic percentage weights in buildGenerationPlan', () => {
      const targets = buildGenerationPlan(
        {
          bloom: { analyze: 100 },
          difficulty: { MEDIUM: 100 },
          duplicate_policy: 'PREVENT',
          model_name: 'mistral:latest',
          model_provider: 'ollama',
          question_count: 10,
          styles: { SCENARIO: 100 },
          temperature: 0.15,
          topics: { topicA: 80, topicB: 20 },
          types: { MCQ: 100 },
        },
        ['topicA', 'topicB'],
      );

      expect(targets.filter((t) => t.topicId === 'topicA')).toHaveLength(8);
      expect(targets.filter((t) => t.topicId === 'topicB')).toHaveLength(2);
    });

    it('preserves valid is_correct flag without overwriting from model_answer and does not fabricate Option A', () => {
      const target: PlanTarget = {
        bloomSlug: 'analyze',
        difficultySlug: 'MEDIUM',
        sequenceNumber: 1,
        styleSlug: 'ANALYTICAL',
        topicId: null,
        typeSlug: 'MCQ',
      };

      const preserved = normalizeSynthesizedQuestion(
        {
          model_answer:
            'Option A is wrong because it confuses latency with throughput.',
          options: [
            { is_correct: false, option_text: 'Latency' },
            { is_correct: true, option_text: 'Throughput' },
            { is_correct: false, option_text: 'Jitter' },
            { is_correct: false, option_text: 'Bandwidth' },
          ],
          stem: 'Which metric measures completed requests per unit time in a queue?',
        },
        target,
      );
      expect(preserved?.options?.[1]?.is_correct).toBe(true);
      expect(preserved?.options?.[0]?.is_correct).toBe(false);

      const noCorrect = normalizeSynthesizedQuestion(
        {
          options: [
            { is_correct: false, option_text: 'Choice 1' },
            { is_correct: false, option_text: 'Choice 2' },
            { is_correct: false, option_text: 'Choice 3' },
            { is_correct: false, option_text: 'Choice 4' },
          ],
          stem: 'Which protocol guarantees strong linearizability across replicas?',
        },
        target,
      );
      expect(noCorrect?.options?.some((o) => o.is_correct)).toBe(false);
    });
  });
});
