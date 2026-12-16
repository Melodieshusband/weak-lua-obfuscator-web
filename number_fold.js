const _NUMBER_RE = /0[xX][0-9a-fA-F_]+|0[bB][01_]+|(?:\d[\d_]*\.\d[\d_]*|\.\d[\d_]*|\d[\d_]*)(?:[eE][+-]?\d[\d_]*)?/y;
const _IDENT_RE = /^[a-zA-Z0-9_]$/;

function _isIdentBoundaryOk(source, start, end) {
  if (start > 0 && _IDENT_RE.test(source[start - 1])) return false;
  if (end < source.length && _IDENT_RE.test(source[end])) return false;
  return true;
}

export function extractNumbers(source) {
  const found = [];
  let i = 0;
  const n = source.length;
  let inString = null;
  let inLongBracket = null;
  let longLevel = null;
  while (i < n) {
    if (inString !== null) {
      if (source[i] === '\\' && i + 1 < n) {
        i += 2;
        continue;
      }
      if (source[i] === inString) {
        inString = null;
      }
      i += 1;
      continue;
    }
    if (inLongBracket !== null) {
      const close = ']' + '='.repeat(longLevel) + ']';
      if (source.slice(i, i + close.length) === close) {
        i += close.length;
        inLongBracket = null;
        longLevel = null;
      } else {
        i += 1;
      }
      continue;
    }
    if (source[i] === '-' && i + 1 < n && source[i + 1] === '-') {
      const j = i + 2;
      if (j < n && source[j] === '[') {
        let k = j + 1;
        let level = 0;
        while (k < n && source[k] === '=') {
          level += 1;
          k += 1;
        }
        if (k < n && source[k] === '[') {
          inLongBracket = true;
          longLevel = level;
          i = k + 1;
          continue;
        }
      }
      while (i < n && source[i] !== '\n') i += 1;
      continue;
    }
    if (source[i] === '[' && i + 1 < n) {
      let j = i + 1;
      let level = 0;
      while (j < n && source[j] === '=') {
        level += 1;
        j += 1;
      }
      if (j < n && source[j] === '[') {
        inLongBracket = true;
        longLevel = level;
        i = j + 1;
        continue;
      }
    }
    if (source[i] === '"' || source[i] === "'") {
      inString = source[i];
      i += 1;
      continue;
    }
    if (/^\d$/.test(source[i]) || (source[i] === '.' && i + 1 < n && /^\d$/.test(source[i + 1]))) {
      _NUMBER_RE.lastIndex = i;
      const m = _NUMBER_RE.exec(source);
      if (m && _isIdentBoundaryOk(source, m.index, _NUMBER_RE.lastIndex)) {
        const text = m[0];
        found.push([m.index, _NUMBER_RE.lastIndex, text]);
        i = _NUMBER_RE.lastIndex;
        continue;
      }
    }
    i += 1;
  }
  return found;
}

function _parseNumber(text) {
  const clean = text.replace(/_/g, '');
  const lower = clean.toLowerCase();
  if (lower.startsWith('0x')) {
    return [Number.parseInt(clean.slice(2), 16), true, true];
  }
  if (lower.startsWith('0b')) {
    return [Number.parseInt(clean.slice(2), 2), true, true];
  }
  if (clean.includes('.') || lower.includes('e')) {
    return [Number.parseFloat(clean), false, false];
  }
  return [Number.parseInt(clean, 10), false, true];
}

function _makeExpr(value, isHex, isInt, rng) {
  if (!isInt || !Number.isInteger(value)) {
    return String(value);
  }
  const ival = Math.trunc(value);
  const style = rng.randint(1, 4);
  if (style === 1) {
    const a = rng.randint(1, 999999);
    const b = ival - a;
    return `(${a}+(${b}))`;
  } else if (style === 2) {
    const a = rng.randint(1, 999999);
    const b = ival + a;
    return `(${b}-${a})`;
  } else if (style === 3 && ival !== 0) {
    const a = rng.randint(2, 17);
    if (ival % a === 0) {
      return `(${a}*${Math.trunc(ival / a)})`;
    }
    const a2 = rng.randint(1, 999999);
    const b2 = ival - a2;
    return `(${a2}+(${b2}))`;
  } else {
    const a = rng.randint(1, 999999);
    const b = ival - a;
    return `(${a}+(${b}))`;
  }
}

export function foldNumbers(source, rng, minValue = 2) {
  const numbers = extractNumbers(source);
  if (!numbers || numbers.length === 0) return source;
  const result = [];
  let prev = 0;
  for (const [start, end, text] of numbers) {
    const [value, isHex, isInt] = _parseNumber(text);
    if (isInt && Math.abs(value) < minValue) {
      continue;
    }
    result.push(source.slice(prev, start));
    const expr = _makeExpr(value, isHex, isInt, rng);
    result.push(expr);
    prev = end;
  }
  result.push(source.slice(prev));
  return result.join('');
}
