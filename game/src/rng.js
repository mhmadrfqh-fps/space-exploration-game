// A small seeded random source, so one seed always builds the same Reach.
//
// Mulberry32 is tiny, fast and deterministic across browsers; the game only
// ever draws from this one stream while it builds the system, so a screenshot
// seed reproduces its map exactly.

/** Make a generator that returns a float in [0, 1) from a 32-bit seed. */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [min, max). */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** An integer in [min, max]. */
export function rangeInt(random, min, max) {
  return Math.floor(range(random, min, max + 1));
}

/** One element of an array, picked uniformly. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}

/** A random angle in radians. */
export function angle(random) {
  return random() * Math.PI * 2;
}
