import { Buf as Buffer, hmacSha256Raw, deflateRaw, inflateRaw } from './compat.js';
import { randbits32, shuffle, tokenBytes } from './rng.js';

export const MASK32 = 0xFFFFFFFF;
export const CHACHA_ROUNDS = 20;
export const CHACHA_CONST = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574];
export const DEFAULT_ROT = [16, 12, 8, 7];

export function rotl32(x, n) {
  x = x >>> 0;
  n = n & 31;
  if (n === 0) return x;
  return ((x << n) | (x >>> (32 - n))) >>> 0;
}

export function quarterRound(s, a, b, c, d, rot = DEFAULT_ROT) {
  const [r1, r2, r3, r4] = rot;
  s[a] = (s[a] + s[b]) >>> 0;
  s[d] = (s[d] ^ s[a]) >>> 0;
  s[d] = rotl32(s[d], r1);
  s[c] = (s[c] + s[d]) >>> 0;
  s[b] = (s[b] ^ s[c]) >>> 0;
  s[b] = rotl32(s[b], r2);
  s[a] = (s[a] + s[b]) >>> 0;
  s[d] = (s[d] ^ s[a]) >>> 0;
  s[d] = rotl32(s[d], r3);
  s[c] = (s[c] + s[d]) >>> 0;
  s[b] = (s[b] ^ s[c]) >>> 0;
  s[b] = rotl32(s[b], r4);
}

export function chachaBlock(key, counter, nonce, constWords = CHACHA_CONST, rot = DEFAULT_ROT) {
  const state = [
    constWords[0] >>> 0, constWords[1] >>> 0, constWords[2] >>> 0, constWords[3] >>> 0,
    key[0] >>> 0, key[1] >>> 0, key[2] >>> 0, key[3] >>> 0,
    key[4] >>> 0, key[5] >>> 0, key[6] >>> 0, key[7] >>> 0,
    counter >>> 0,
    nonce[0] >>> 0, nonce[1] >>> 0, nonce[2] >>> 0,
  ];
  const w = state.slice();
  for (let i = 0; i < Math.floor(CHACHA_ROUNDS / 2); i++) {
    quarterRound(w, 0, 4, 8, 12, rot);
    quarterRound(w, 1, 5, 9, 13, rot);
    quarterRound(w, 2, 6, 10, 14, rot);
    quarterRound(w, 3, 7, 11, 15, rot);
    quarterRound(w, 0, 5, 10, 15, rot);
    quarterRound(w, 1, 6, 11, 12, rot);
    quarterRound(w, 2, 7, 8, 13, rot);
    quarterRound(w, 3, 4, 9, 14, rot);
  }
  const out = new Array(16);
  for (let i = 0; i < 16; i++) {
    out[i] = (w[i] + state[i]) >>> 0;
  }
  return out;
}

export function keystream(key, nonceLo, nonceHi, n, constWords = CHACHA_CONST, rot = DEFAULT_ROT) {
  const out = Buffer.alloc(Math.ceil(n / 64) * 64 || 0);
  let pos = 0;
  let counter = 0;
  while (pos < n) {
    const words = chachaBlock(key, counter, [0, nonceLo, nonceHi], constWords, rot);
    for (let i = 0; i < 16; i++) {
      out.writeUInt32LE(words[i] >>> 0, pos);
      pos += 4;
    }
    counter = (counter + 1) >>> 0;
  }
  return out.subarray(0, n);
}

export function randomRot() {
  const pool = [];
  for (let i = 1; i < 32; i++) pool.push(i);
  shuffle(pool);
  return pool.slice(0, 4);
}

export function makeSeeds() {
  const key = [];
  for (let i = 0; i < 8; i++) key.push(randbits32());
  return {
    KEY: key,
    NONCE_BASE: randbits32(),
    MK: randbits32(),
    CC: [randbits32(), randbits32(), randbits32(), randbits32()],
    ROT: randomRot(),
    MACKEY: tokenBytes(32),
    NC: [randbits32(), randbits32()],
    AS: randbits32(),
  };
}

export function hmacSha256(key, data) {
  return hmacSha256Raw(key, data);
}

export function deriveNonce(callId, key, nonceBase, constWords = CHACHA_CONST, rot = DEFAULT_ROT, nc = [0xC2B2AE35, 0x9E3779B9]) {
  const words = chachaBlock(key, callId >>> 0, [nonceBase, nc[0], nc[1]], constWords, rot);
  return [words[0] >>> 0, words[1] >>> 0];
}

export function buildAlphabet(key, nonceBase, constWords = CHACHA_CONST, rot = DEFAULT_ROT, nc = [0xC2B2AE35, 0x9E3779B9], asSeed = 0xA5A5A5A5) {
  const chars = [];
  for (let i = 33; i < 127; i++) {
    if (i !== 34 && i !== 39 && i !== 92) {
      chars.push(String.fromCharCode(i));
    }
  }
  const [nonceLo, nonceHi] = deriveNonce(asSeed, key, nonceBase, constWords, rot, nc);
  const ks = keystream(key, nonceLo, nonceHi, chars.length * 4, constWords, rot);
  for (let i = chars.length - 1; i > 0; i--) {
    const v = ks.readUInt32LE(i * 4);
    const j = v % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export function saltedId(callId, s0, s2, s3) {
  const t0 = Math.imul(s0 >>> 0, 1000003) >>> 0;
  const t2 = Math.imul(s2 >>> 0, 7919) >>> 0;
  const t3 = Math.imul(s3 >>> 0, 104729) >>> 0;
  return (((callId >>> 0) + t0 + t2 + t3) >>> 0);
}

export function base91Encode(data, alphabet) {
  let b = 0;
  let nbits = 0;
  const out = [];
  for (let idx = 0; idx < data.length; idx++) {
    const byte = data[idx];
    b |= byte << nbits;
    nbits += 8;
    if (nbits > 13) {
      let v = b & 8191;
      if (v > 88) {
        b >>= 13;
        nbits -= 13;
      } else {
        v = b & 16383;
        b >>= 14;
        nbits -= 14;
      }
      out.push(alphabet[v % 91]);
      out.push(alphabet[Math.floor(v / 91)]);
    }
  }
  if (nbits) {
    out.push(alphabet[b % 91]);
    if (nbits > 7 || b > 90) {
      out.push(alphabet[Math.floor(b / 91)]);
    }
  }
  return out.join('');
}

export function base91Decode(encoded, ra) {
  let b = 0;
  let nbits = 0;
  let v = -1;
  const out = [];
  for (let idx = 0; idx < encoded.length; idx++) {
    const ch = encoded[idx];
    const c = ra.get(ch);
    if (c === undefined) return null;
    if (v < 0) {
      v = c;
    } else {
      v += c * 91;
      b |= v << nbits;
      nbits += (v & 8191) > 88 ? 13 : 14;
      while (nbits >= 8) {
        out.push(b & 255);
        b >>= 8;
        nbits -= 8;
      }
      v = -1;
    }
  }
  if (v >= 0) {
    out.push((b | (v << nbits)) & 255);
  }
  return Buffer.from(out);
}

export function deflateCompress(data) {
  return deflateRaw(data);
}

export function deflateDecompress(data) {
  return inflateRaw(data);
}

export function packPayload(raw, allowCompress = true) {
  if (allowCompress) {
    const compressed = deflateCompress(raw);
    if (compressed.length < raw.length) {
      return Buffer.concat([Buffer.from([1]), compressed]);
    }
  }
  return Buffer.concat([Buffer.from([0]), raw]);
}

export function unpackPayload(payload) {
  if (!payload || payload.length === 0) return Buffer.alloc(0);
  const flag = payload[0];
  const body = payload.subarray(1);
  if (flag === 1) {
    return deflateDecompress(body);
  }
  return body;
}

export function encodeString(text, callId, seeds, allowCompress = true, salt = null) {
  const key = seeds.KEY;
  const constWords = seeds.CC ?? CHACHA_CONST;
  const rot = seeds.ROT ?? DEFAULT_ROT;
  const nc = seeds.NC ?? [0xC2B2AE35, 0x9E3779B9];
  const asSeed = seeds.AS ?? 0xA5A5A5A5;
  const alphabet = buildAlphabet(key, seeds.NONCE_BASE, constWords, rot, nc, asSeed);
  if (alphabet.length !== 91) return null;
  const payload = packPayload(Buffer.from(text, 'utf8'), allowCompress);
  const effId = salt ? saltedId(callId, salt[0], salt[1], salt[2]) : callId;
  const [nonceLo, nonceHi] = deriveNonce(effId, key, seeds.NONCE_BASE, constWords, rot, nc);
  const ks = keystream(key, nonceLo, nonceHi, payload.length, constWords, rot);
  const encrypted = Buffer.allocUnsafe(payload.length);
  for (let i = 0; i < payload.length; i++) {
    encrypted[i] = payload[i] ^ ks[i];
  }
  return base91Encode(encrypted, alphabet);
}

export function decodeString(encoded, callId, seeds, salt = null) {
  const key = seeds.KEY;
  const constWords = seeds.CC ?? CHACHA_CONST;
  const rot = seeds.ROT ?? DEFAULT_ROT;
  const nc = seeds.NC ?? [0xC2B2AE35, 0x9E3779B9];
  const asSeed = seeds.AS ?? 0xA5A5A5A5;
  const alphabet = buildAlphabet(key, seeds.NONCE_BASE, constWords, rot, nc, asSeed);
  const ra = new Map();
  for (let i = 0; i < alphabet.length; i++) {
    ra.set(alphabet[i], i);
  }
  const encrypted = base91Decode(encoded, ra);
  if (encrypted === null) return null;
  const effId = salt ? saltedId(callId, salt[0], salt[1], salt[2]) : callId;
  const [nonceLo, nonceHi] = deriveNonce(effId, key, seeds.NONCE_BASE, constWords, rot, nc);
  const ks = keystream(key, nonceLo, nonceHi, encrypted.length, constWords, rot);
  const payload = Buffer.allocUnsafe(encrypted.length);
  for (let i = 0; i < encrypted.length; i++) {
    payload[i] = encrypted[i] ^ ks[i];
  }
  const data = unpackPayload(payload);
  return data.toString('utf8');
}

export function encryptBytes(data, callId, seeds) {
  const key = seeds.KEY;
  const constWords = seeds.CC ?? CHACHA_CONST;
  const rot = seeds.ROT ?? DEFAULT_ROT;
  const nc = seeds.NC ?? [0xC2B2AE35, 0x9E3779B9];
  const [nonceLo, nonceHi] = deriveNonce(callId, key, seeds.NONCE_BASE, constWords, rot, nc);
  const ks = keystream(key, nonceLo, nonceHi, data.length, constWords, rot);
  const out = Buffer.allocUnsafe(data.length);
  for (let i = 0; i < data.length; i++) {
    out[i] = data[i] ^ ks[i];
  }
  return out;
}
