export function matchLongBracketOpen(source, i, n) {
  if (source[i] !== '[') return null;
  let j = i + 1;
  let level = 0;
  while (j < n && source[j] === '=') {
    level += 1;
    j += 1;
  }
  if (j < n && source[j] === '[') {
    return [level, j + 1];
  }
  return null;
}

export function findLongBracketClose(source, i, n, level) {
  const close = ']' + '='.repeat(level) + ']';
  const idx = source.indexOf(close, i);
  if (idx === -1) return [n, n];
  return [idx, idx + close.length];
}

export function extractStrings(source) {
  const found = [];
  let i = 0;
  const n = source.length;
  const escMap = {
    n: '\n',
    t: '\t',
    r: '\r',
    '\\': '\\',
    '"': '"',
    "'": "'",
    a: '\x07',
    b: '\b',
    f: '\f',
    v: '\v',
  };
  while (i < n) {
    if (source[i] === '-' && i + 1 < n && source[i + 1] === '-') {
      const bracket = matchLongBracketOpen(source, i + 2, n);
      if (bracket !== null) {
        let [level, contentStart] = bracket;
        if (contentStart < n && source[contentStart] === '\n') contentStart += 1;
        const [, closeEnd] = findLongBracketClose(source, contentStart, n, level);
        i = closeEnd;
      } else {
        while (i < n && source[i] !== '\n') i += 1;
      }
      continue;
    }
    const bracket = matchLongBracketOpen(source, i, n);
    if (bracket !== null) {
      const [level, contentStart] = bracket;
      const start = i;
      let cs = contentStart;
      if (cs < n && source[cs] === '\n') cs += 1;
      const [closeStart, closeEnd] = findLongBracketClose(source, cs, n, level);
      const value = source.slice(cs, closeStart);
      found.push([start, closeEnd, value]);
      i = closeEnd;
      continue;
    }
    if (source[i] === '"' || source[i] === "'") {
      const q = source[i];
      const start = i;
      i += 1;
      const s = [];
      while (i < n && source[i] !== q) {
        if (source[i] === '\\' && i + 1 < n) {
          i += 1;
          if (/^\d$/.test(source[i])) {
            const j = i;
            while (i < n && i - j < 3 && /^\d$/.test(source[i])) i += 1;
            s.push(String.fromCharCode(Number.parseInt(source.slice(j, i), 10)));
            continue;
          } else if ((source[i] === 'x' || source[i] === 'X') && i + 2 < n && /^[0-9a-fA-F]{2}$/.test(source.slice(i + 1, i + 3))) {
            s.push(String.fromCharCode(Number.parseInt(source.slice(i + 1, i + 3), 16)));
            i += 3;
            continue;
          } else if (source[i] === 'u' && i + 1 < n && source[i + 1] === '{') {
            const cb = source.indexOf('}', i + 2);
            if (cb !== -1 && cb - (i + 2) <= 8) {
              const hs = source.slice(i + 2, cb);
              if (hs.length > 0 && /^[0-9a-fA-F]+$/.test(hs)) {
                s.push(String.fromCodePoint(Number.parseInt(hs, 16)));
                i = cb + 1;
                continue;
              }
            }
          } else if (source[i] === 'z') {
            i += 1;
            while (i < n && ' \t\r\n'.includes(source[i])) i += 1;
            continue;
          } else if (source[i] === '\r' || source[i] === '\n') {
            if (source[i] === '\r' && i + 1 < n && source[i + 1] === '\n') i += 1;
            s.push('\n');
            i += 1;
            continue;
          }
          s.push(escMap[source[i]] ?? source[i]);
          i += 1;
        } else {
          s.push(source[i]);
          i += 1;
        }
      }
      i += 1;
      found.push([start, i, s.join('')]);
      continue;
    }
    i += 1;
  }
  return found;
}

export function foldStrings(source, encodeFn, varK, rng) {
  const strings = extractStrings(source);
  if (!strings || strings.length === 0) return source;
  const result = [];
  let prev = 0;
  for (const [start, end, value] of strings) {
    result.push(source.slice(prev, start));
    const [enc, cid, s0, s2, s3] = encodeFn(value);
    result.push(`${varK}("${enc}",1,${s0},${cid},${cid},${s2},${s3})`);
    prev = end;
  }
  result.push(source.slice(prev));
  return result.join('');
}
