/**
 * Proportional rebalancing helper that guarantees:
 * 1. The changedKey is set to exact newValue (sanitized finite value clamped 0..100).
 * 2. Negative/non-finite entries in `current` are clamped to >= 0 BEFORE distribution.
 * 3. Other keys are scaled proportionally so the total sum is STRICTLY 100%.
 * 4. Handles 100% case (others zeroed) and from-zero case (others distributed evenly).
 */
export function rebalancePercentages<T extends string>(
  current: Record<T, number>,
  changedKey: T,
  newValue: number,
): Record<T, number> {
  const safeNewValue = Number.isFinite(newValue) ? newValue : 0;
  const clampedVal = Math.max(0, Math.min(100, Math.round(safeNewValue)));
  const keys = Object.keys(current) as T[];
  const otherKeys = keys.filter((k) => k !== changedKey);

  if (otherKeys.length === 0) {
    return { [changedKey]: 100 } as unknown as Record<T, number>;
  }

  const sanitized = {} as Record<T, number>;
  for (const k of keys) {
    const raw = Number(current[k]);
    sanitized[k] = Number.isFinite(raw) ? Math.max(0, raw) : 0;
  }

  const next = { ...sanitized } as Record<T, number>;
  next[changedKey] = clampedVal;

  const remaining = 100 - clampedVal;

  if (clampedVal === 100) {
    for (const k of otherKeys) {
      next[k] = 0;
    }
    return next;
  }

  const otherSum = otherKeys.reduce((sum, k) => sum + sanitized[k], 0);

  if (otherSum <= 0) {
    const baseShare = Math.floor(remaining / otherKeys.length);
    let remDiff = remaining - baseShare * otherKeys.length;
    for (const k of otherKeys) {
      const extra = remDiff > 0 ? 1 : 0;
      next[k] = baseShare + extra;
      if (remDiff > 0) remDiff -= 1;
    }
    return next;
  }

  // Largest-remainder (Hamilton) allocation guarantees exact sum === remaining with non-negative ints
  const quotas = otherKeys.map((key) => {
    const exact = (sanitized[key] / otherSum) * remaining;
    const floored = Math.floor(exact);
    return {
      floored,
      key,
      remainder: exact - floored,
    };
  });

  let allocated = quotas.reduce((sum, item) => sum + item.floored, 0);
  let leftover = remaining - allocated;

  quotas.sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < quotas.length && leftover > 0; i++) {
    quotas[i]!.floored += 1;
    allocated += 1;
    leftover -= 1;
  }

  for (const item of quotas) {
    next[item.key] = Math.max(0, item.floored);
  }

  return next;
}

/**
 * Largest-remainder (Hamilton) integer allocator.
 * Distributes `total` integer items across keys proportionally to `weights`,
 * guaranteeing non-negative integer counts whose sum ALWAYS equals `Math.max(0, Math.round(total))`.
 */
export function largestRemainderAllocate<T extends string>(
  total: number,
  weights: Record<T, number>,
): Record<T, number> {
  const keys = Object.keys(weights) as T[];
  const result = {} as Record<T, number>;
  if (keys.length === 0) return result;

  const safeTotal = Number.isFinite(total) && total > 0 ? Math.round(total) : 0;

  if (safeTotal === 0) {
    for (const k of keys) result[k] = 0;
    return result;
  }

  const cleanWeights = keys.map((key) => {
    const w = Number(weights[key]);
    return {
      key,
      weight: Number.isFinite(w) && w > 0 ? w : 0,
    };
  });

  const weightSum = cleanWeights.reduce((sum, item) => sum + item.weight, 0);
  if (weightSum <= 0) {
    for (const k of keys) result[k] = 0;
    return result;
  }

  const quotas = cleanWeights.map(({ key, weight }) => {
    const exact = (weight / weightSum) * safeTotal;
    const floored = Math.floor(exact);
    return {
      floored,
      key,
      remainder: exact - floored,
    };
  });

  let leftover =
    safeTotal - quotas.reduce((sum, item) => sum + item.floored, 0);

  quotas.sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < quotas.length && leftover > 0; i++) {
    quotas[i]!.floored += 1;
    leftover -= 1;
  }

  for (const item of quotas) {
    result[item.key] = item.floored;
  }

  return result;
}
