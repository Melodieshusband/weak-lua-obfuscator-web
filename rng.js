import { randomBytes } from './compat.js';

export function randbits32() {
  const b = randomBytes(4);
  return (((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0);
}

export function randbelow(n) {
  if (n <= 1) return 0;
  if (n <= 0x100000000) {
    const limit = Math.floor(0x100000000 / n) * n;
    while (true) {
      const r = randbits32();
      if (r < limit) return r % n;
    }
  }
  const limit = Math.floor(0x20000000000000 / n) * n;
  while (true) {
    const b = randomBytes(7);
    const val = (b[0] & 0x1F) * 0x1000000000000 + b[1] * 0x10000000000 + b[2] * 0x100000000 + b[3] * 0x1000000 + b[4] * 0x10000 + b[5] * 0x100 + b[6];
    if (val < limit) return val % n;
  }
}

function randomInt(min, max) {
  return min + randbelow(max - min);
}

export function randint(a, b) {
  return randomInt(a, b + 1);
}

export function choice(arr) {
  return arr[randomInt(0, arr.length)];
}

export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function sample(arr, k) {
  const copy = arr.slice();
  shuffle(copy);
  return copy.slice(0, k);
}

export function tokenBytes(n) {
  return randomBytes(n);
}

export function randrange(start, stop, step = 1) {
  if (stop === undefined) {
    return randbelow(start);
  }
  const width = stop - start;
  if (step === 1) {
    if (width <= 0) return start;
    return start + randomInt(0, width);
  }
  const n = Math.floor((width + step - (step > 0 ? 1 : -1)) / step);
  if (n <= 0) return start;
  return start + randomInt(0, n) * step;
}

export function createRng() {
  return {
    randint,
    randbelow,
    randrange,
    randbits32,
    choice,
    shuffle,
    sample,
    random() {
      return randomInt(0, 0x100000000) / 0x100000000;
    },
    uniform(a, b) {
      return a + (randomInt(0, 0x100000000) / 0x100000000) * (b - a);
    },
  };
}
