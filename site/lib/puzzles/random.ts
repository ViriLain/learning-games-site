export interface RandomSource {
  next(): number;
  int(minInclusive: number, maxInclusive: number): number;
  shuffle<T>(values: readonly T[]): T[];
}

const UINT32_RANGE = 0x1_0000_0000;

export function createSeededRandom(seed: number): RandomSource {
  if (!Number.isSafeInteger(seed)) {
    throw new RangeError("Random seed must be a safe integer.");
  }

  let state = seed >>> 0;

  const nextUint32 = () => {
    state = (state + 0x6d2b_79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return (value ^ (value >>> 14)) >>> 0;
  };

  const random: RandomSource = {
    next() {
      return nextUint32() / UINT32_RANGE;
    },

    int(minInclusive, maxInclusive) {
      if (
        !Number.isSafeInteger(minInclusive) ||
        !Number.isSafeInteger(maxInclusive) ||
        minInclusive > maxInclusive
      ) {
        throw new RangeError(
          "Random integer bounds must be safe integers in ascending order.",
        );
      }

      const range = maxInclusive - minInclusive + 1;
      if (!Number.isSafeInteger(range)) {
        throw new RangeError("Random integer range must be a safe integer.");
      }
      if (range > UINT32_RANGE) {
        throw new RangeError(
          "Random integer range cannot exceed the 32-bit output space.",
        );
      }

      if (range === UINT32_RANGE) {
        return minInclusive + nextUint32();
      }

      const acceptanceLimit = Math.floor(UINT32_RANGE / range) * range;
      let value: number;
      do {
        value = nextUint32();
      } while (value >= acceptanceLimit);

      return minInclusive + (value % range);
    },

    shuffle<T>(values: readonly T[]) {
      const shuffled = [...values];

      for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const swapIndex = random.int(0, index);
        [shuffled[index], shuffled[swapIndex]] = [
          shuffled[swapIndex],
          shuffled[index],
        ];
      }

      return shuffled;
    },
  };

  return random;
}

export function createProductionSeed(): number {
  const crypto = globalThis.crypto;

  if (!crypto || typeof crypto.getRandomValues !== "function") {
    throw new Error("Secure random seed generation is unavailable.");
  }

  // Crypto protects seed selection; the resulting puzzle PRNG is not cryptographic.
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

export function createProductionRandom(): RandomSource {
  return createSeededRandom(createProductionSeed());
}
