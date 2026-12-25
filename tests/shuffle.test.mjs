// The shuffle: each index by rejection sampling, and every order equally likely.
import { describe, expect, test } from 'bun:test';
import { randomBelow, shuffle } from '../src/lib/shuffle.mjs';

/** A rand32 that returns the given values in turn, and fails if it runs out. */
const scripted = (values) => {
  let i = 0;
  return () => {
    if (i >= values.length) throw new Error('scripted rand32 ran out');
    return values[i++];
  };
};

/** A seeded 32-bit generator (mulberry32), so the distribution tests give the same result every run. */
const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
};

describe('randomBelow', () => {
  test('a value at or above the largest multiple of n is redrawn', () => {
    // n = 3: 2^32 % 3 = 1, so the limit is 2^32 - 1 and 2^32 - 1 is redrawn.
    expect(randomBelow(3, scripted([2 ** 32 - 1, 7]))).toBe(1);
    expect(randomBelow(3, scripted([2 ** 32 - 2]))).toBe((2 ** 32 - 2) % 3);
  });

  test('n = 1 and n = 2^32 need no redraw', () => {
    expect(randomBelow(1, scripted([2 ** 32 - 1]))).toBe(0);
    expect(randomBelow(2 ** 32, scripted([2 ** 32 - 1]))).toBe(2 ** 32 - 1);
  });

  test.each([0, -1, 1.5, 2 ** 32 + 1, NaN])('n = %p is refused', (n) => {
    expect(() => randomBelow(n, scripted([0]))).toThrow(RangeError);
  });

  test('every value below n comes up, and nothing else', () => {
    const seen = new Set();
    const rand = seeded(1);
    for (let k = 0; k < 2000; k++) seen.add(randomBelow(5, rand));
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4]);
  });
});

describe('shuffle', () => {
  test('keeps every item, in place', () => {
    const a = [1, 2, 3, 4, 5, 6, 7];
    const out = shuffle(a);
    expect(out).toBe(a);
    expect([...a].sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  test('empty and single lists draw nothing', () => {
    expect(shuffle([], scripted([]))).toEqual([]);
    expect(shuffle(['a'], scripted([]))).toEqual(['a']);
  });

  test('is Fisher-Yates: index i swaps with a draw below i + 1, from the end', () => {
    // [a b c]: i = 2 draws below 3 -> 0 (swap c, a: c b a); i = 1 draws below 2 -> 1 (stay).
    expect(shuffle(['a', 'b', 'c'], scripted([0, 1]))).toEqual(['c', 'b', 'a']);
  });

  test('all 6 orders of 3 items come up about equally often', () => {
    const runs = 60000;
    const counts = new Map();
    const rand = seeded(42);
    for (let k = 0; k < runs; k++) {
      const key = shuffle(['a', 'b', 'c'], rand).join('');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(counts.size).toBe(6);
    // Chi-square with 5 degrees of freedom; 20.5 is the 0.1% critical value.
    // The generator is seeded, so this result is the same every run.
    const expected = runs / 6;
    const chi2 = [...counts.values()].reduce((s, c) => s + (c - expected) ** 2 / expected, 0);
    expect(chi2).toBeLessThan(20.5);
  });
});
