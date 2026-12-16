import { Buf as Buffer } from './compat.js';
import { randbelow } from './rng.js';

export const MLTN_MAGIC = Buffer.from('MLTN', 'ascii');
export const MELODIE_DECOY = "Melodie doesn't approve of skidding be a good boy";
export const MLTN_VERSION = 1;

export const TYPE_NIL = 0;
export const TYPE_BOOL = 1;
export const TYPE_NUMBER = 2;
export const TYPE_STRING = 3;
export const TYPE_FUNC = 4;
export const TYPE_SMALLINT = 5;
export const TYPE_FLOAT32 = 6;
export const TYPE_STRREF = 7;
export const TYPE_INT = 8;

export function zigzagEncode(n) {
  const bn = BigInt(n);
  return bn >= 0n ? (bn << 1n) : (((-bn) << 1n) - 1n);
}

export function zigzagDecode(z) {
  const bz = BigInt(z);
  const res = (bz & 1n) === 0n ? (bz >> 1n) : -((bz + 1n) >> 1n);
  return Number(res);
}

export function writeUvarint(n) {
  let v = BigInt(n);
  const out = [];
  while (true) {
    const b = Number(v & 0x7Fn);
    v >>= 7n;
    if (v > 0n) {
      out.push(b | 0x80);
    } else {
      out.push(b);
      break;
    }
  }
  return Buffer.from(out);
}

export function readUvarint(data, i) {
  let shift = 0n;
  let result = 0n;
  while (true) {
    const b = data[i];
    i += 1;
    result |= BigInt(b & 0x7F) << shift;
    if ((b & 0x80) === 0) {
      break;
    }
    shift += 7n;
  }
  return [Number(result), i];
}

export function rollLcgStep(state) {
  return (Math.imul(state, 1103515245) + 12345) & 0xFF;
}

export function nextByteMask(state, prev) {
  const newState = rollLcgStep(state);
  const mask = (newState ^ (Math.imul(prev, 31) & 0xFF)) & 0xFF;
  return [newState, mask];
}

export class MltnCipherStream {
  constructor(seed) {
    this.state = seed & 0xFF;
    this.prev = seed & 0xFF;
  }

  nextMask() {
    const [newState, mask] = nextByteMask(this.state, this.prev);
    this.state = newState;
    this.prev = mask;
    return mask;
  }

  process(data) {
    const out = Buffer.allocUnsafe(data.length);
    for (let i = 0; i < data.length; i++) {
      out[i] = data[i] ^ this.nextMask();
    }
    return out;
  }
}

export const RLE_MIN_RUN = 4;
export const RLE_MAX_RUN = 255;

export function pickRepeatMarker(usedValues) {
  const used = new Set(usedValues);
  for (let k = 0; k < 68; k++) used.add(k);
  for (let v = 255; v >= 0; v--) {
    if (!used.has(v)) return v;
  }
  throw new Error('no free byte value available for RLE marker');
}

export function pickTwoMarkers(usedValues) {
  const used = new Set(usedValues);
  for (let k = 0; k < 68; k++) used.add(k);
  const found = [];
  for (let v = 255; v >= 0; v--) {
    if (!used.has(v)) {
      found.push(v);
      if (found.length === 2) return [found[0], found[1]];
    }
  }
  throw new Error('not enough free byte values for RLE+DICT markers');
}

export function rleEncodeOps(opList, marker, dictMarker = null) {
  const out = [];
  let i = 0;
  const n = opList.length;
  while (i < n) {
    const op = opList[i];
    let run = 1;
    while (i + run < n && opList[i + run] === op && run < RLE_MAX_RUN) {
      run += 1;
    }
    if (dictMarker !== null && run === dictMarker) {
      run -= 1;
    }
    if (run >= RLE_MIN_RUN && op !== marker) {
      out.push(marker, op, run);
      i += run;
    } else if (op === marker) {
      out.push(marker, op, 1);
      i += 1;
    } else {
      out.push(op);
      i += 1;
    }
  }
  return out;
}

export function rleDecodeOps(stream, marker) {
  const out = [];
  let i = 0;
  const n = stream.length;
  while (i < n) {
    const v = stream[i];
    if (v === marker) {
      const op = stream[i + 1];
      const run = stream[i + 2];
      for (let k = 0; k < run; k++) out.push(op);
      i += 3;
    } else {
      out.push(v);
      i += 1;
    }
  }
  return out;
}

export function _splitAtoms(stream, marker) {
  const atoms = [];
  let i = 0;
  const n = stream.length;
  while (i < n) {
    if (stream[i] === marker) {
      atoms.push([stream[i], stream[i + 1], stream[i + 2]]);
      i += 3;
    } else {
      atoms.push([stream[i]]);
      i += 1;
    }
  }
  return atoms;
}

export function _atomsToStream(atoms) {
  const out = [];
  for (const a of atoms) {
    for (const x of a) out.push(x);
  }
  return out;
}

export const DICT_MIN_PATTERN = 2;
export const DICT_MAX_PATTERN = 4;
export const DICT_MIN_OCCURRENCES = 3;
export const DICT_MAX_ENTRIES = 63;

function patternKey(pat) {
  return pat.map((a) => a.join(',')).join('|');
}

export function buildDictionary(atoms) {
  const counts = new Map();
  const patByKey = new Map();
  const n = atoms.length;
  for (let plen = DICT_MIN_PATTERN; plen <= DICT_MAX_PATTERN; plen++) {
    for (let i = 0; i <= n - plen; i++) {
      const pat = atoms.slice(i, i + plen);
      const key = patternKey(pat);
      if (!patByKey.has(key)) patByKey.set(key, pat);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }

  function score(key, cnt) {
    const pat = patByKey.get(key);
    let elemCount = 0;
    for (const a of pat) elemCount += a.length;
    return (elemCount - 1) * cnt;
  }

  const candidates = [];
  for (const [key, cnt] of counts.entries()) {
    if (cnt >= DICT_MIN_OCCURRENCES) {
      candidates.push([key, cnt]);
    }
  }
  candidates.sort((a, b) => score(b[0], b[1]) - score(a[0], a[1]));

  const chosen = [];
  const chosenKeys = new Set();
  for (const [key] of candidates) {
    if (chosen.length >= DICT_MAX_ENTRIES) break;
    if (!chosenKeys.has(key)) {
      chosenKeys.add(key);
      chosen.push(patByKey.get(key));
    }
  }
  return chosen;
}

export function dictEncodeAtoms(atoms, dictionary, dictMarker) {
  if (!dictionary || dictionary.length === 0) {
    return _atomsToStream(atoms);
  }
  const indexOf = new Map();
  let maxPlen = 0;
  for (let idx = 0; idx < dictionary.length; idx++) {
    const pat = dictionary[idx];
    indexOf.set(patternKey(pat), idx);
    if (pat.length > maxPlen) maxPlen = pat.length;
  }
  const out = [];
  let i = 0;
  const n = atoms.length;
  while (i < n) {
    let matched = false;
    for (let plen = Math.min(maxPlen, n - i); plen >= DICT_MIN_PATTERN; plen--) {
      const win = atoms.slice(i, i + plen);
      const key = patternKey(win);
      const idx = indexOf.get(key);
      if (idx !== undefined) {
        out.push(dictMarker, idx, plen);
        i += plen;
        matched = true;
        break;
      }
    }
    if (!matched) {
      for (const x of atoms[i]) out.push(x);
      i += 1;
    }
  }
  return out;
}

export function dictDecodeStream(stream, dictMarker, dictionary) {
  const out = [];
  let i = 0;
  const n = stream.length;
  while (i < n) {
    const v = stream[i];
    if (v === dictMarker) {
      const idx = stream[i + 1];
      const pat = dictionary[idx];
      for (const atom of pat) {
        for (const x of atom) out.push(x);
      }
      i += 3;
    } else {
      out.push(v);
      i += 1;
    }
  }
  return out;
}

export function serializeDictionary(dictionary, marker) {
  const parts = [writeUvarint(dictionary.length)];
  for (const pat of dictionary) {
    const flat = _atomsToStream(pat);
    parts.push(writeUvarint(flat.length));
    parts.push(Buffer.from(flat));
  }
  return Buffer.concat(parts);
}

export function encodeOpcodeChain(opList, protoSeed, marker = null, dictMarker = null, dictionary = null) {
  let stream;
  if (marker === null) {
    stream = opList;
  } else {
    const rleStream = rleEncodeOps(opList, marker, dictMarker);
    if (dictMarker !== null && dictionary && dictionary.length > 0) {
      const atoms = _splitAtoms(rleStream, marker);
      stream = dictEncodeAtoms(atoms, dictionary, dictMarker);
    } else {
      stream = rleStream;
    }
  }
  let state = protoSeed & 0xFF;
  let prev = protoSeed & 0xFF;
  const out = [];
  for (const op of stream) {
    const [newState, mask] = nextByteMask(state, prev);
    state = newState;
    const enc = (op ^ mask) & 0xFF;
    out.push(enc);
    prev = op & 0xFF;
  }
  return out;
}

export function encodeConstPlain(val, stringPoolIndex = null) {
  if (val === null || val === undefined) {
    return Buffer.from([TYPE_NIL]);
  }
  if (typeof val === 'boolean') {
    return Buffer.from([TYPE_BOOL, val ? 1 : 0]);
  }
  if (typeof val === 'number') {
    if (!Object.is(val, -0) && Number.isInteger(val) && Number.isSafeInteger(val)) {
      if (val >= -128 && val <= 127) {
        return Buffer.from([TYPE_SMALLINT, val & 0xFF]);
      }
      return Buffer.concat([Buffer.from([TYPE_INT]), writeUvarint(zigzagEncode(val))]);
    }
    const f32Buf = Buffer.allocUnsafe(4);
    f32Buf.writeFloatLE(val, 0);
    const f32Roundtrip = f32Buf.readFloatLE(0);
    if (f32Roundtrip === val && !Number.isNaN(val)) {
      return Buffer.concat([Buffer.from([TYPE_FLOAT32]), f32Buf]);
    }
    const f64Buf = Buffer.allocUnsafe(8);
    f64Buf.writeDoubleLE(val, 0);
    return Buffer.concat([Buffer.from([TYPE_NUMBER]), f64Buf]);
  }
  if (typeof val === 'bigint') {
    if (val >= -128n && val <= 127n) {
      return Buffer.from([TYPE_SMALLINT, Number(val) & 0xFF]);
    }
    return Buffer.concat([Buffer.from([TYPE_INT]), writeUvarint(zigzagEncode(val))]);
  }
  if (typeof val === 'string') {
    if (stringPoolIndex !== null) {
      return Buffer.concat([Buffer.from([TYPE_STRREF]), writeUvarint(stringPoolIndex)]);
    }
    const enc = Buffer.from(val, 'utf8');
    return Buffer.concat([Buffer.from([TYPE_STRING]), writeUvarint(enc.length), enc]);
  }
  return Buffer.from([TYPE_NIL]);
}

export function buildStringPool(allStrings) {
  const seen = new Map();
  const pool = [];
  for (const s of allStrings) {
    if (!seen.has(s)) {
      seen.set(s, pool.length);
      pool.push(s);
    }
  }
  return [pool, seen];
}

export function encodeStringPoolBlock(pool, poolSeed) {
  const parts = [writeUvarint(pool.length)];
  for (const s of pool) {
    const enc = Buffer.from(s, 'utf8');
    parts.push(writeUvarint(enc.length));
    parts.push(enc);
  }
  const cipher = new MltnCipherStream(poolSeed);
  return cipher.process(Buffer.concat(parts));
}

export function encodeConstBlock(consts, constSeed, stringIndexMap = null) {
  const parts = [];
  for (const c of consts) {
    if (stringIndexMap !== null && typeof c === 'string') {
      parts.push(encodeConstPlain(c, stringIndexMap.get(c)));
    } else {
      parts.push(encodeConstPlain(c));
    }
  }
  const cipher = new MltnCipherStream(constSeed);
  return cipher.process(Buffer.concat(parts));
}

export function encodeInstructionFields(a = null, b = null, c = null) {
  const parts = [];
  for (const v of [a, b, c]) {
    if (v !== null && v !== undefined) {
      parts.push(writeUvarint(v >>> 0));
    }
  }
  return Buffer.concat(parts);
}

export function genSeed() {
  return randbelow(256);
}

export function writeEncUvarint(n, seed = null) {
  if (seed === null) seed = genSeed();
  const plain = writeUvarint(n);
  const cipher = new MltnCipherStream(seed);
  const enc = cipher.process(plain);
  return Buffer.concat([Buffer.from([seed]), enc]);
}

export function readEncUvarint(data, i) {
  const seed = data[i];
  i += 1;
  let state = seed & 0xFF;
  let prev = seed & 0xFF;
  let result = 0n;
  let shift = 0n;
  while (true) {
    const raw = data[i];
    i += 1;
    const [newState, mask] = nextByteMask(state, prev);
    state = newState;
    const b = raw ^ mask;
    prev = mask & 0xFF;
    result |= BigInt(b & 0x7F) << shift;
    if ((b & 0x80) === 0) {
      break;
    }
    shift += 7n;
  }
  return [Number(result), i];
}
