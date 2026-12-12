/**
 * Strips surrounding markdown code fences (```json ... ```) from LLM output.
 */
export function stripMarkdownCodeFence(rawOutput: string): string {
  let cleaned = (rawOutput || '').trim();
  const codeBlockMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (codeBlockMatch && codeBlockMatch[1]) {
    cleaned = codeBlockMatch[1].trim();
  } else if (cleaned.startsWith('```')) {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```\s*$/, '')
      .trim();
  }
  return cleaned;
}

/**
 * Extracts and sanitizes a JSON payload from raw LLM output, normalizing common
 * boolean key typos and stripping trailing commas.
 */
export function extractJsonPayload(rawOutput: string): string {
  let cleaned = stripMarkdownCodeFence(rawOutput);

  cleaned = cleaned
    .replace(/"is_corrent"\s*:/gi, '"is_correct":')
    .replace(/"isn't:correct"\s*:\s*false/gi, '"is_correct": false')
    .replace(/"isn't:correct"\s*:\s*true/gi, '"is_correct": true')
    .replace(/"is_incorrect"\s*:\s*false/gi, '"is_correct": true')
    .replace(/"is_incorrect"\s*:\s*true/gi, '"is_correct": false')
    .replace(/"isCorrect"\s*:/gi, '"is_correct":')
    .replace(/"correct"\s*:/gi, '"is_correct":')
    .replace(/,\s*([}\]])/g, '$1');

  return cleaned;
}

/**
 * Determines whether the character at `index` is escaped by an odd number of
 * immediately preceding backslashes (so `\\"` is NOT an escaped quote).
 */
function isEscaped(str: string, index: number): boolean {
  let backslashes = 0;
  for (let i = index - 1; i >= 0 && str[i] === '\\'; i--) {
    backslashes++;
  }
  return backslashes % 2 === 1;
}

/**
 * Safely parses JSON from potentially noisy or truncated LLM responses.
 * Uses a proper LIFO delimiter stack (`{` / `[`) and handles escaped backslashes
 * before quotes (`\\"`) when repairing truncated JSON.
 */
export function safeParseJson(jsonStr: string): Record<string, unknown> | null {
  try {
    const direct = JSON.parse(jsonStr);
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
    return null;
  } catch {
    const firstBrace = jsonStr.indexOf('{');
    if (firstBrace < 0) return null;

    const lastBrace = jsonStr.lastIndexOf('}');
    if (lastBrace > firstBrace) {
      const sliced = jsonStr
        .slice(firstBrace, lastBrace + 1)
        .replace(/,\s*([}\]])/g, '$1');
      try {
        const parsed = JSON.parse(sliced);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // Fix unescaped newlines inside JSON string literals
        try {
          const sanitizedNewlines = sliced.replace(
            /(?<=:\s*"[^"]*)\n(?=[^"]*")/g,
            '\\n',
          );
          const parsed = JSON.parse(sanitizedNewlines);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return parsed as Record<string, unknown>;
          }
        } catch {
          // Fall through to truncation repair
        }
      }
    }

    // Truncation repair: close unclosed strings and unwind open delimiters in LIFO order
    try {
      let repair = jsonStr.slice(firstBrace).trim();
      let inString = false;
      const stack: Array<'{' | '['> = [];

      for (let i = 0; i < repair.length; i++) {
        const ch = repair[i]!;
        if (ch === '"' && !isEscaped(repair, i)) {
          inString = !inString;
          continue;
        }
        if (!inString) {
          if (ch === '{' || ch === '[') {
            stack.push(ch);
          } else if (ch === '}' && stack.at(-1) === '{') {
            stack.pop();
          } else if (ch === ']' && stack.at(-1) === '[') {
            stack.pop();
          }
        }
      }

      if (inString) {
        // If trailing lone backslash would escape the closing quote, remove it
        if (isEscaped(repair + '"', repair.length)) {
          repair = repair.slice(0, -1);
        }
        repair += '"';
      }

      // Strip trailing commas or dangling colons before closing delimiters
      repair = repair.replace(/,\s*$/, '');

      for (let i = stack.length - 1; i >= 0; i--) {
        repair += stack[i] === '{' ? '}' : ']';
      }

      const repaired = JSON.parse(repair);
      if (
        repaired &&
        typeof repaired === 'object' &&
        !Array.isArray(repaired)
      ) {
        return repaired as Record<string, unknown>;
      }
    } catch {
      // Ignore repair failure
    }

    return null;
  }
}
