import { describe, expect, it } from 'vitest';
import {
  largestRemainderAllocate,
  rebalancePercentages,
} from '../src/app/utils/distribution';

describe('rebalancePercentages', () => {
  it('strictly sums to 100 across normal slider adjustments', () => {
    const next = rebalancePercentages(
      { easy: 20, hard: 30, medium: 50 },
      'easy',
      40,
    );
    expect(next.easy).toBe(40);
    expect(next.easy + next.medium + next.hard).toBe(100);
    expect(next.medium).toBeGreaterThanOrEqual(0);
    expect(next.hard).toBeGreaterThanOrEqual(0);
  });

  it('guards against NaN and Infinity in newValue', () => {
    const fromNan = rebalancePercentages({ a: 50, b: 50 }, 'a', Number.NaN);
    expect(fromNan).toEqual({ a: 0, b: 100 });

    const fromInf = rebalancePercentages(
      { a: 50, b: 50 },
      'a',
      Number.POSITIVE_INFINITY,
    );
    expect(fromInf).toEqual({ a: 0, b: 100 });
  });

  it('clamps negative values in current before distributing remainder', () => {
    const next = rebalancePercentages({ a: 40, b: -30, c: 90 }, 'a', 50);
    expect(next.a).toBe(50);
    expect(next.b).toBeGreaterThanOrEqual(0);
    expect(next.c).toBeGreaterThanOrEqual(0);
    expect(next.a + next.b + next.c).toBe(100);
  });

  it('handles 100% and from-zero rebalance cases cleanly', () => {
    const allOne = rebalancePercentages({ a: 25, b: 25, c: 50 }, 'a', 100);
    expect(allOne).toEqual({ a: 100, b: 0, c: 0 });

    const fromZero = rebalancePercentages({ a: 100, b: 0, c: 0 }, 'a', 40);
    expect(fromZero.a).toBe(40);
    expect(fromZero.b + fromZero.c).toBe(60);
    expect(fromZero.a + fromZero.b + fromZero.c).toBe(100);
  });
});

describe('largestRemainderAllocate', () => {
  it('allocates exact integer counts summing to total (fixing 2+5+9=16/15 rounding drift)', () => {
    const counts = largestRemainderAllocate(15, {
      easy: 15,
      hard: 55,
      medium: 30,
    });
    const sum = counts.easy + counts.medium + counts.hard;
    expect(sum).toBe(15);
    expect(counts.easy).toBeGreaterThanOrEqual(0);
    expect(counts.medium).toBeGreaterThanOrEqual(0);
    expect(counts.hard).toBeGreaterThanOrEqual(0);
  });

  it('handles 0 total, negative weights, and all-zero weights safely', () => {
    expect(largestRemainderAllocate(0, { a: 50, b: 50 })).toEqual({
      a: 0,
      b: 0,
    });
    expect(largestRemainderAllocate(10, { a: 0, b: 0 })).toEqual({
      a: 0,
      b: 0,
    });
    const withNeg = largestRemainderAllocate(10, { a: -20, b: 50, c: 50 });
    expect(withNeg).toEqual({ a: 0, b: 5, c: 5 });
  });
});
