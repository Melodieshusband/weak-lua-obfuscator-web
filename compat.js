const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

class BrowserBuffer extends Uint8Array {
    static alloc(size, fill = 0) {
        const b = new BrowserBuffer(size);
        if (fill !== 0) b.fill(fill);
        return b;
    }

    static allocUnsafe(size) {
        return new BrowserBuffer(size);
    }

    static from(value, encoding = 'utf8') {
        if (typeof value === 'string') {
            if (encoding === 'ascii' || encoding === 'latin1') {
                const b = new BrowserBuffer(value.length);
                for (let i = 0; i < value.length; i++) {
                    b[i] = value.charCodeAt(i) & 0xFF;
                }
                return b;
            }
            if (encoding === 'hex') {
                const len = Math.floor(value.length / 2);
                const b = new BrowserBuffer(len);
                for (let i = 0; i < len; i++) {
                    b[i] = Number.parseInt(value.slice(i * 2, i * 2 + 2), 16) & 0xFF;
                }
                return b;
            }
            const encoded = textEncoder.encode(value);
            const b = new BrowserBuffer(encoded.length);
            b.set(encoded);
            return b;
        }
        if (ArrayBuffer.isView(value)) {
            const b = new BrowserBuffer(value.byteLength);
            b.set(new Uint8Array(value.buffer, value.byteOffset, value.byteLength));
            return b;
        }
        if (value instanceof ArrayBuffer) {
            const b = new BrowserBuffer(value.byteLength);
            b.set(new Uint8Array(value));
            return b;
        }
        if (Array.isArray(value) || (value && typeof value[Symbol.iterator] === 'function')) {
            const arr = Array.from(value);
            const b = new BrowserBuffer(arr.length);
            for (let i = 0; i < arr.length; i++) {
                b[i] = arr[i] & 0xFF;
            }
            return b;
        }
        return new BrowserBuffer(0);
    }

    static concat(list, totalLength = null) {
        let len = totalLength;
        if (len === null || len === undefined) {
            len = 0;
            for (const item of list) len += item.length;
        }
        const out = new BrowserBuffer(len);
        let offset = 0;
        for (const item of list) {
            if (offset >= len) break;
            const take = Math.min(item.length, len - offset);
            out.set(item.subarray(0, take), offset);
            offset += take;
        }
        return out;
    }

    static isBuffer(obj) {
        return obj instanceof Uint8Array;
    }

    subarray(start, end) {
        const sub = super.subarray(start, end);
        return new BrowserBuffer(sub.buffer, sub.byteOffset, sub.byteLength);
    }

    slice(start, end) {
        const sl = super.slice(start, end);
        const b = new BrowserBuffer(sl.length);
        b.set(sl);
        return b;
    }

    equals(other) {
        if (!(other instanceof Uint8Array) || this.length !== other.length) return false;
        for (let i = 0; i < this.length; i++) {
            if (this[i] !== other[i]) return false;
        }
        return true;
    }

    copy(target, targetStart = 0, sourceStart = 0, sourceEnd = this.length) {
        const len = Math.min(sourceEnd - sourceStart, target.length - targetStart);
        if (len <= 0) return 0;
        target.set(this.subarray(sourceStart, sourceStart + len), targetStart);
        return len;
    }

    toString(encoding = 'utf8') {
        if (encoding === 'hex') {
            let s = '';
            for (let i = 0; i < this.length; i++) {
                s += this[i].toString(16).padStart(2, '0');
            }
            return s;
        }
        if (encoding === 'ascii' || encoding === 'latin1') {
            let s = '';
            for (let i = 0; i < this.length; i++) {
                s += String.fromCharCode(this[i]);
            }
            return s;
        }
        return textDecoder.decode(this);
    }

    readUInt8(offset = 0) {
        return this[offset];
    }

    writeUInt8(value, offset = 0) {
        this[offset] = value & 0xFF;
        return offset + 1;
    }

    readUInt16LE(offset = 0) {
        return (this[offset] | (this[offset + 1] << 8)) >>> 0;
    }

    writeUInt16LE(value, offset = 0) {
        this[offset] = value & 0xFF;
        this[offset + 1] = (value >>> 8) & 0xFF;
        return offset + 2;
    }

    readUInt16BE(offset = 0) {
        return ((this[offset] << 8) | this[offset + 1]) >>> 0;
    }

    writeUInt16BE(value, offset = 0) {
        this[offset] = (value >>> 8) & 0xFF;
        this[offset + 1] = value & 0xFF;
        return offset + 2;
    }

    readUInt32LE(offset = 0) {
        return (this[offset] | (this[offset + 1] << 8) | (this[offset + 2] << 16) | (this[offset + 3] << 24)) >>> 0;
    }

    writeUInt32LE(value, offset = 0) {
        this[offset] = value & 0xFF;
        this[offset + 1] = (value >>> 8) & 0xFF;
        this[offset + 2] = (value >>> 16) & 0xFF;
        this[offset + 3] = (value >>> 24) & 0xFF;
        return offset + 4;
    }

    readUInt32BE(offset = 0) {
        return ((this[offset] << 24) | (this[offset + 1] << 16) | (this[offset + 2] << 8) | this[offset + 3]) >>> 0;
    }

    writeUInt32BE(value, offset = 0) {
        this[offset] = (value >>> 24) & 0xFF;
        this[offset + 1] = (value >>> 16) & 0xFF;
        this[offset + 2] = (value >>> 8) & 0xFF;
        this[offset + 3] = value & 0xFF;
        return offset + 4;
    }

    writeInt32LE(value, offset = 0) {
        return this.writeUInt32LE(value >>> 0, offset);
    }

    readFloatLE(offset = 0) {
        const dv = new DataView(this.buffer, this.byteOffset + offset, 4);
        return dv.getFloat32(0, true);
    }

    writeFloatLE(value, offset = 0) {
        const dv = new DataView(this.buffer, this.byteOffset + offset, 4);
        dv.setFloat32(0, value, true);
        return offset + 4;
    }

    readDoubleLE(offset = 0) {
        const dv = new DataView(this.buffer, this.byteOffset + offset, 8);
        return dv.getFloat64(0, true);
    }

    readBigUInt64LE(offset = 0) {
        const dv = new DataView(this.buffer, this.byteOffset + offset, 8);
        return dv.getBigUint64(0, true);
    }

    writeBigUInt64LE(value, offset = 0) {
        const dv = new DataView(this.buffer, this.byteOffset + offset, 8);
        dv.setBigUint64(0, BigInt(value), true);
        return offset + 8;
    }

    writeDoubleLE(value, offset = 0) {
        const dv = new DataView(this.buffer, this.byteOffset + offset, 8);
        dv.setFloat64(0, value, true);
        return offset + 8;
    }
}

export const Buf = typeof globalThis.Buffer === 'function' ? globalThis.Buffer : BrowserBuffer;

export function randomBytes(n) {
    const out = Buf.allocUnsafe(n);
    globalThis.crypto.getRandomValues(out);
    return out;
}

const SHA256_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x, n) {
    return ((x >>> n) | (x << (32 - n))) >>> 0;
}

export function sha256(data) {
    const bytes = data instanceof Uint8Array ? data : Buf.from(data);
    const bitLen = bytes.length * 8;
    const padLen = ((bytes.length + 9 + 63) & ~63);
    const padded = new Uint8Array(padLen);
    padded.set(bytes);
    padded[bytes.length] = 0x80;
    const hi = Math.floor(bitLen / 0x100000000);
    const lo = bitLen >>> 0;
    const dv = new DataView(padded.buffer);
    dv.setUint32(padLen - 8, hi, false);
    dv.setUint32(padLen - 4, lo, false);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);

    for (let off = 0; off < padLen; off += 64) {
        for (let i = 0; i < 16; i++) {
            w[i] = dv.getUint32(off + i * 4, false);
        }
        for (let i = 16; i < 64; i++) {
            const s0 = (rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0;
            const s1 = (rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0;
            w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
        }
        let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
        for (let i = 0; i < 64; i++) {
            const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
            const ch = ((e & f) ^ (~e & g)) >>> 0;
            const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
            const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
            const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
            const temp2 = (S0 + maj) >>> 0;
            h = g; g = f; f = e; e = (d + temp1) >>> 0;
            d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
        }
        h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
        h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }

    const out = Buf.allocUnsafe(32);
    const outDv = new DataView(out.buffer, out.byteOffset, 32);
    outDv.setUint32(0, h0, false); outDv.setUint32(4, h1, false);
    outDv.setUint32(8, h2, false); outDv.setUint32(12, h3, false);
    outDv.setUint32(16, h4, false); outDv.setUint32(20, h5, false);
    outDv.setUint32(24, h6, false); outDv.setUint32(28, h7, false);
    return out;
}

export function hmacSha256Raw(key, data) {
    let k = key instanceof Uint8Array ? key : Buf.from(key);
    if (k.length > 64) k = sha256(k);
    const ipad = new Uint8Array(64);
    const opad = new Uint8Array(64);
    for (let i = 0; i < 64; i++) {
        const kb = i < k.length ? k[i] : 0;
        ipad[i] = kb ^ 0x36;
        opad[i] = kb ^ 0x5c;
    }
    const msg = data instanceof Uint8Array ? data : Buf.from(data);
    const inner = new Uint8Array(64 + msg.length);
    inner.set(ipad, 0);
    inner.set(msg, 64);
    const innerHash = sha256(inner);
    const outer = new Uint8Array(64 + 32);
    outer.set(opad, 0);
    outer.set(innerHash, 64);
    return sha256(outer);
}

export function sha1(data) {
    const bytes = data instanceof Uint8Array ? data : Buf.from(data);
    const bitLen = bytes.length * 8;
    const padLen = ((bytes.length + 9 + 63) & ~63);
    const padded = new Uint8Array(padLen);
    padded.set(bytes);
    padded[bytes.length] = 0x80;
    const dv = new DataView(padded.buffer);
    dv.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    dv.setUint32(padLen - 4, bitLen >>> 0, false);

    let h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0;
    const w = new Uint32Array(80);
    const rotl = (x, n) => ((x << n) | (x >>> (32 - n))) >>> 0;

    for (let off = 0; off < padLen; off += 64) {
        for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
        for (let i = 16; i < 80; i++) w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
        let a = h0, b = h1, c = h2, d = h3, e = h4;
        for (let i = 0; i < 80; i++) {
            let f, k;
            if (i < 20) { f = (b & c) | (~b & d); k = 0x5A827999; }
            else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; }
            else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; }
            else { f = b ^ c ^ d; k = 0xCA62C1D6; }
            const temp = (rotl(a, 5) + (f >>> 0) + e + k + w[i]) >>> 0;
            e = d; d = c; c = rotl(b, 30); b = a; a = temp;
        }
        h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
    }

    const out = Buf.allocUnsafe(20);
    const outDv = new DataView(out.buffer, out.byteOffset, 20);
    outDv.setUint32(0, h0, false); outDv.setUint32(4, h1, false);
    outDv.setUint32(8, h2, false); outDv.setUint32(12, h3, false); outDv.setUint32(16, h4, false);
    return out;
}

const MD5_S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5,  9, 14, 20, 5,  9, 14, 20, 5,  9, 14, 20, 5,  9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];
const MD5_K = new Uint32Array(64);
for (let i = 0; i < 64; i++) {
    MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
}

export function md5(data) {
    const bytes = data instanceof Uint8Array ? data : Buf.from(data);
    const bitLen = bytes.length * 8;
    const padLen = ((bytes.length + 9 + 63) & ~63);
    const padded = new Uint8Array(padLen);
    padded.set(bytes);
    padded[bytes.length] = 0x80;
    const dv = new DataView(padded.buffer);
    dv.setUint32(padLen - 8, bitLen >>> 0, true);
    dv.setUint32(padLen - 4, Math.floor(bitLen / 0x100000000), true);

    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    const m = new Uint32Array(16);
    const rotl = (x, n) => ((x << n) | (x >>> (32 - n))) >>> 0;

    for (let off = 0; off < padLen; off += 64) {
        for (let i = 0; i < 16; i++) m[i] = dv.getUint32(off + i * 4, true);
        let A = a0, B = b0, C = c0, D = d0;
        for (let i = 0; i < 64; i++) {
            let F, g;
            if (i < 16) { F = (B & C) | (~B & D); g = i; }
            else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
            else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
            else { F = C ^ (B | ~D); g = (7 * i) % 16; }
            F = (F + A + MD5_K[i] + m[g]) >>> 0;
            A = D; D = C; C = B;
            B = (B + rotl(F, MD5_S[i])) >>> 0;
        }
        a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
    }

    const out = Buf.allocUnsafe(16);
    const outDv = new DataView(out.buffer, out.byteOffset, 16);
    outDv.setUint32(0, a0, true); outDv.setUint32(4, b0, true);
    outDv.setUint32(8, c0, true); outDv.setUint32(12, d0, true);
    return out;
}

const LEN_BASE = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
const LEN_EXTRA = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
const DIST_BASE = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
const DIST_EXTRA = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
const CLEN_ORDER = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];

function revBits(v, n) {
    let r = 0;
    for (let i = 0; i < n; i++) {
        r = (r << 1) | (v & 1);
        v >>>= 1;
    }
    return r;
}

const FIXED_LIT_CODES = new Uint16Array(288);
const FIXED_LIT_LENS = new Uint8Array(288);
for (let i = 0; i <= 143; i++) { FIXED_LIT_CODES[i] = revBits(0x30 + i, 8); FIXED_LIT_LENS[i] = 8; }
for (let i = 144; i <= 255; i++) { FIXED_LIT_CODES[i] = revBits(0x190 + (i - 144), 9); FIXED_LIT_LENS[i] = 9; }
for (let i = 256; i <= 279; i++) { FIXED_LIT_CODES[i] = revBits(i - 256, 7); FIXED_LIT_LENS[i] = 7; }
for (let i = 280; i <= 287; i++) { FIXED_LIT_CODES[i] = revBits(0xC0 + (i - 280), 8); FIXED_LIT_LENS[i] = 8; }

function buildHuffTree(lengths) {
    let maxLen = 0;
    for (let i = 0; i < lengths.length; i++) {
        if (lengths[i] > maxLen) maxLen = lengths[i];
    }
    const blCount = new Int32Array(maxLen + 1);
    for (let i = 0; i < lengths.length; i++) {
        if (lengths[i] > 0) blCount[lengths[i]]++;
    }
    const nextCode = new Int32Array(maxLen + 1);
    let code = 0;
    for (let bits = 1; bits <= maxLen; bits++) {
        code = (code + blCount[bits - 1]) << 1;
        nextCode[bits] = code;
    }
    const map = new Map();
    for (let n = 0; n < lengths.length; n++) {
        const len = lengths[n];
        if (len !== 0) {
            const c = nextCode[len]++;
            map.set((len << 16) | revBits(c, len), n);
        }
    }
    return { map, maxLen };
}

const FIXED_LIT_TREE = buildHuffTree(FIXED_LIT_LENS);
const FIXED_DIST_LENS = new Uint8Array(32).fill(5);
const FIXED_DIST_TREE = buildHuffTree(FIXED_DIST_LENS);

export function deflateRaw(input) {
    const src = input instanceof Uint8Array ? input : Buf.from(input);
    const out = [];
    let bitBuf = 0;
    let bitCnt = 0;

    function writeBits(val, len) {
        bitBuf |= (val << bitCnt);
        bitCnt += len;
        while (bitCnt >= 8) {
            out.push(bitBuf & 0xFF);
            bitBuf >>>= 8;
            bitCnt -= 8;
        }
    }

    writeBits(1, 1);
    writeBits(1, 2);

    const head = new Int32Array(32768).fill(-1);
    const prev = new Int32Array(src.length).fill(-1);
    let pos = 0;

    while (pos < src.length) {
        let bestLen = 0;
        let bestDist = 0;
        if (pos + 2 < src.length) {
            const h = ((src[pos] << 10) ^ (src[pos + 1] << 5) ^ src[pos + 2]) & 0x7FFF;
            let cur = head[h];
            prev[pos] = cur;
            head[h] = pos;
            let chain = 0;
            const maxChain = 64;
            const minPos = Math.max(0, pos - 32768);
            while (cur >= minPos && chain < maxChain) {
                if (src[cur] === src[pos] && src[cur + bestLen] === src[pos + bestLen]) {
                    let l = 1;
                    const maxL = Math.min(258, src.length - pos);
                    while (l < maxL && src[cur + l] === src[pos + l]) l++;
                    if (l >= 3 && l > bestLen) {
                        bestLen = l;
                        bestDist = pos - cur;
                        if (bestLen === 258) break;
                    }
                }
                cur = prev[cur];
                chain++;
            }
        }

        if (bestLen >= 3) {
            let li = 0;
            while (li < 28 && LEN_BASE[li + 1] <= bestLen) li++;
            const litSym = 257 + li;
            writeBits(FIXED_LIT_CODES[litSym], FIXED_LIT_LENS[litSym]);
            if (LEN_EXTRA[li] > 0) writeBits(bestLen - LEN_BASE[li], LEN_EXTRA[li]);

            let di = 0;
            while (di < 29 && DIST_BASE[di + 1] <= bestDist) di++;
            writeBits(revBits(di, 5), 5);
            if (DIST_EXTRA[di] > 0) writeBits(bestDist - DIST_BASE[di], DIST_EXTRA[di]);

            const end = pos + bestLen;
            pos++;
            while (pos < end) {
                if (pos + 2 < src.length) {
                    const h2 = ((src[pos] << 10) ^ (src[pos + 1] << 5) ^ src[pos + 2]) & 0x7FFF;
                    prev[pos] = head[h2];
                    head[h2] = pos;
                }
                pos++;
            }
        } else {
            const b = src[pos++];
            writeBits(FIXED_LIT_CODES[b], FIXED_LIT_LENS[b]);
        }
    }

    writeBits(FIXED_LIT_CODES[256], FIXED_LIT_LENS[256]);
    if (bitCnt > 0) out.push(bitBuf & 0xFF);
    return Buf.from(out);
}

export function inflateRaw(input) {
    const src = input instanceof Uint8Array ? input : Buf.from(input);
    const out = [];
    let bytePos = 0;
    let bitBuf = 0;
    let bitCnt = 0;

    function readBits(n) {
        while (bitCnt < n) {
            if (bytePos >= src.length) throw new Error('Unexpected end of deflate stream');
            bitBuf |= (src[bytePos++] << bitCnt);
            bitCnt += 8;
        }
        const val = bitBuf & ((1 << n) - 1);
        bitBuf >>>= n;
        bitCnt -= n;
        return val;
    }

    function readSym(tree) {
        let code = 0;
        for (let len = 1; len <= tree.maxLen; len++) {
            code |= (readBits(1) << (len - 1));
            const sym = tree.map.get((len << 16) | code);
            if (sym !== undefined) return sym;
        }
        throw new Error('Invalid Huffman symbol');
    }

    let bfinal = 0;
    while (!bfinal) {
        bfinal = readBits(1);
        const btype = readBits(2);
        if (btype === 0) {
            bitBuf = 0;
            bitCnt = 0;
            const len = src[bytePos] | (src[bytePos + 1] << 8);
            bytePos += 4;
            for (let i = 0; i < len; i++) out.push(src[bytePos++]);
        } else if (btype === 1 || btype === 2) {
            let litTree = FIXED_LIT_TREE;
            let distTree = FIXED_DIST_TREE;
            if (btype === 2) {
                const hlit = readBits(5) + 257;
                const hdist = readBits(5) + 1;
                const hclen = readBits(4) + 4;
                const clenLens = new Uint8Array(19);
                for (let i = 0; i < hclen; i++) clenLens[CLEN_ORDER[i]] = readBits(3);
                const clenTree = buildHuffTree(clenLens);
                const total = hlit + hdist;
                const lens = new Uint8Array(total);
                let idx = 0;
                while (idx < total) {
                    const sym = readSym(clenTree);
                    if (sym < 16) {
                        lens[idx++] = sym;
                    } else if (sym === 16) {
                        const rep = readBits(2) + 3;
                        const prev = lens[idx - 1];
                        for (let r = 0; r < rep; r++) lens[idx++] = prev;
                    } else if (sym === 17) {
                        const rep = readBits(3) + 3;
                        for (let r = 0; r < rep; r++) lens[idx++] = 0;
                    } else {
                        const rep = readBits(7) + 11;
                        for (let r = 0; r < rep; r++) lens[idx++] = 0;
                    }
                }
                litTree = buildHuffTree(lens.subarray(0, hlit));
                distTree = buildHuffTree(lens.subarray(hlit));
            }
            while (true) {
                const sym = readSym(litTree);
                if (sym === 256) break;
                if (sym < 256) {
                    out.push(sym);
                } else {
                    const li = sym - 257;
                    const len = LEN_BASE[li] + readBits(LEN_EXTRA[li]);
                    const di = readSym(distTree);
                    const dist = DIST_BASE[di] + readBits(DIST_EXTRA[di]);
                    for (let i = 0; i < len; i++) {
                        out.push(out[out.length - dist]);
                    }
                }
            }
        } else {
            throw new Error('Invalid deflate block type');
        }
    }

    return Buf.from(out);
}
