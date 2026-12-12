import type { SupabaseClient } from '@supabase/supabase-js';

export interface ReferenceTables {
  bloom: Map<string, string>; // slug -> id
  difficulty: Map<string, string>; // slug -> id
  styles: Map<string, string>; // slug -> id
  types: Map<string, string>; // slug -> id
}

let cachedReferences: ReferenceTables | null = null;

export function clearReferenceCache(): void {
  cachedReferences = null;
}

/**
 * Loads lookup reference tables (bloom_levels, difficulty_levels, question_types, question_styles).
 * Verifies every query succeeded and never caches empty or failed results.
 */
export async function loadReferences(
  client: SupabaseClient,
): Promise<ReferenceTables> {
  if (cachedReferences) return cachedReferences;

  const [bloomRes, diffRes, typeRes, styleRes] = await Promise.all([
    client.from('bloom_levels').select('id, slug'),
    client.from('difficulty_levels').select('id, slug'),
    client.from('question_types').select('id, slug'),
    client.from('question_styles').select('id, slug'),
  ]);

  if (bloomRes.error) {
    throw new Error(`Failed to load bloom_levels: ${bloomRes.error.message}`);
  }
  if (diffRes.error) {
    throw new Error(
      `Failed to load difficulty_levels: ${diffRes.error.message}`,
    );
  }
  if (typeRes.error) {
    throw new Error(`Failed to load question_types: ${typeRes.error.message}`);
  }
  if (styleRes.error) {
    throw new Error(
      `Failed to load question_styles: ${styleRes.error.message}`,
    );
  }

  const bloom = new Map<string, string>();
  for (const b of bloomRes.data ?? []) {
    bloom.set(b.slug.toLowerCase(), b.id);
    bloom.set(b.slug.toUpperCase(), b.id);
  }

  const difficulty = new Map<string, string>();
  for (const d of diffRes.data ?? []) {
    difficulty.set(d.slug.toUpperCase(), d.id);
    difficulty.set(d.slug.toLowerCase(), d.id);
  }

  const types = new Map<string, string>();
  for (const t of typeRes.data ?? []) {
    types.set(t.slug.toUpperCase(), t.id);
    types.set(t.slug.toLowerCase(), t.id);
  }

  const styles = new Map<string, string>();
  for (const s of styleRes.data ?? []) {
    styles.set(s.slug.toUpperCase(), s.id);
    styles.set(s.slug.toLowerCase(), s.id);
  }

  const tables: ReferenceTables = { bloom, difficulty, styles, types };

  if (
    bloom.size > 0 &&
    difficulty.size > 0 &&
    types.size > 0 &&
    styles.size > 0
  ) {
    cachedReferences = tables;
  }

  return tables;
}
