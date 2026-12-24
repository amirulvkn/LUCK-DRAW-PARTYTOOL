/** Returns an unbiased integer in [min, max] inclusive using crypto when available. */
export function randomIntInclusive(min: number, max: number): number {
  const span = max - min + 1;
  if (span <= 1) return min;
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / span) * span;
    let val = 0;
    do {
      crypto.getRandomValues(arr);
      val = arr[0];
    } while (val >= limit);
    return min + (val % span);
  }
  return min + Math.floor(Math.random() * span);
}

/** Interactive final-pick extra coast steps: 5 + random(1..10) => 6..15 steps. */
export function randomFinalExtraSteps(): number {
  return 5 + randomIntInclusive(1, 10);
}
