// An unbiased shuffle: Fisher-Yates, with each index drawn by rejection
// sampling from 32-bit random values, so every order is equally likely.
// (`Math.floor(r * n)` or `r % n` on a fixed range favours some values.)

/** A random unsigned 32-bit integer from the platform's cryptographic source. */
export function cryptoUint32() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

/**
 * A uniformly random integer in [0, n), for 1 <= n <= 2^32.
 * @param {number} n
 * @param {() => number} [rand32] returns a uniform integer in [0, 2^32)
 */
export function randomBelow(n, rand32 = cryptoUint32) {
  if (!Number.isInteger(n) || n < 1 || n > 2 ** 32) throw new RangeError(`randomBelow: n must be a whole number from 1 to 2^32, not ${n}`);
  // The largest multiple of n that fits in 2^32; values at or above it are
  // redrawn, so each remainder has exactly the same number of sources.
  const limit = 2 ** 32 - (2 ** 32 % n);
  for (;;) {
    const r = rand32();
    if (r < limit) return r % n;
  }
}

/**
 * Shuffles `items` in place and returns it.
 * @template T
 * @param {T[]} items
 * @param {() => number} [rand32]
 * @returns {T[]}
 */
export function shuffle(items, rand32 = cryptoUint32) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1, rand32);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
