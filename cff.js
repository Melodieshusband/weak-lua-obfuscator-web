export const BLOCK_OPENERS = new Set(['if', 'while', 'for', 'function', 'do']);
export const BLOCK_CLOSERS = new Set(['end']);
export const STMT_START_WORDS = new Set([
  'if', 'while', 'for', 'function', 'do', 'local',
  'return', 'break', 'repeat', 'goto',
]);
export const BLOCK_OPEN_WORDS = new Set(['if', 'while', 'for', 'function', 'do', 'repeat']);
export const HEADER_AWAITS_DO = new Set(['for', 'while']);

export function splitStatementsSimple(source) {
  const n = source.length;
  let i = 0;
  let depth = 0;
  let parenDepth = 0;
  let segStart = 0;
  const out = [];
  let segHasContent = false;
  let pendingDo = 0;

  function isIdentChar(ch) {
    return /^[a-zA-Z0-9_]$/.test(ch);
  }

  function peekWordAt(pos) {
    let j = pos;
    while (j < n && isIdentChar(source[j])) j += 1;
    return source.slice(pos, j);
  }

  function flushBefore(pos) {
    if (source.slice(segStart, pos).trim()) {
      out.push(source.slice(segStart, pos));
    }
    segStart = pos;
    segHasContent = false;
  }

  const trailingSkip = [',', '+', '-', '*', '/', '=', 'and', 'or', 'not', '(', '{', '[', '..', '<', '>', '~'];

  while (i < n) {
    const c = source[i];

    if (c === '\n') {
      i += 1;
      if (depth === 0 && parenDepth === 0 && segHasContent) {
        let j = i;
        while (j < n && ' \t\r\n'.includes(source[j])) j += 1;
        if (
          j < n &&
          !')}]'.includes(source[j]) &&
          !(source[j] === '.' || source[j] === ':' || source.slice(j, j + 2) === '..')
        ) {
          const prevNonspace = source.slice(segStart, i).trimEnd();
          if (!trailingSkip.some((suf) => prevNonspace.endsWith(suf))) {
            flushBefore(i);
          }
        }
      }
      continue;
    }

    if (c === ' ' || c === '\t' || c === '\r') {
      i += 1;
      continue;
    }

    if (c === '-' && i + 1 < n && source[i + 1] === '-') {
      if (i + 3 < n && source[i + 2] === '[' && source[i + 3] === '[') {
        i += 4;
        while (i < n && !(source[i] === ']' && i + 1 < n && source[i + 1] === ']')) i += 1;
        i += 2;
      } else {
        while (i < n && source[i] !== '\n') i += 1;
      }
      continue;
    }

    if (c === '[' && i + 1 < n && (source[i + 1] === '[' || source[i + 1] === '=')) {
      let j = i + 1;
      let eqs = 0;
      while (j < n && source[j] === '=') {
        eqs += 1;
        j += 1;
      }
      if (j < n && source[j] === '[') {
        const close = ']' + '='.repeat(eqs) + ']';
        const end = source.indexOf(close, j + 1);
        i = end !== -1 ? end + close.length : n;
        segHasContent = true;
        continue;
      }
    }

    if (c === '"' || c === "'") {
      const q = c;
      i += 1;
      while (i < n && source[i] !== q) {
        if (source[i] === '\\' && i + 1 < n) i += 2;
        else i += 1;
      }
      i += 1;
      segHasContent = true;
      continue;
    }

    if ('([{'.includes(c)) {
      parenDepth += 1;
      i += 1;
      segHasContent = true;
      continue;
    }

    if (')]}'.includes(c)) {
      parenDepth -= 1;
      i += 1;
      segHasContent = true;
      continue;
    }

    if (isIdentChar(c) && !(c >= '0' && c <= '9')) {
      const word = peekWordAt(i);
      if (HEADER_AWAITS_DO.has(word)) {
        depth += 1;
        pendingDo += 1;
      } else if (word === 'do') {
        if (pendingDo > 0) pendingDo -= 1;
        else depth += 1;
      } else if (word === 'if' || word === 'function' || word === 'repeat') {
        depth += 1;
      } else if (word === 'until') {
        depth -= 1;
      } else if (word === 'end') {
        depth -= 1;
      }

      i += word.length;
      segHasContent = true;

      if (depth === 0 && parenDepth === 0 && (word === 'end' || word === 'until')) {
        let j = i;
        if (word === 'until') {
          let pd = 0;
          while (j < n) {
            const ch = source[j];
            if (ch === '(') pd += 1;
            else if (ch === ')') pd -= 1;
            else if (ch === ';' && pd <= 0) {
              j += 1;
              break;
            } else if (ch === '\n' && pd <= 0) {
              break;
            }
            j += 1;
          }
        }
        flushBefore(j);
        i = j;
      }
      continue;
    }

    if (c === ';') {
      i += 1;
      if (depth === 0 && parenDepth === 0) flushBefore(i);
      else segHasContent = true;
      continue;
    }

    i += 1;
    segHasContent = true;
  }

  if (segStart < n) {
    const tail = source.slice(segStart);
    if (tail.trim()) out.push(tail);
  }

  return out.filter((s) => s.trim());
}

const _NAME_RE = '[A-Za-z_][A-Za-z0-9_]*';
const _LOCAL_DECL_RE = new RegExp(`^\\s*local\\s+(${_NAME_RE}(?:\\s*,\\s*${_NAME_RE})*)\\s*(=)?`);
const _LOCAL_FUNCTION_RE = new RegExp(`^\\s*local\\s+function\\s+${_NAME_RE}`);
const _LEADING_COMMENT_RE = /^(\s*(?:--\[\[.*?\]\]|--[^\n]*\n?))*/s;

function _stripLeadingComments(stmt) {
  const m = _LEADING_COMMENT_RE.exec(stmt);
  return m ? stmt.slice(m[0].length) : stmt;
}

function _isUnsafeStatement(stmt) {
  const stripped = _stripLeadingComments(stmt).trim();
  if (stripped.startsWith('goto')) return true;
  if (stripped.includes('::')) return true;
  return false;
}

function _extractFunctionName(stmt) {
  const stripped = _stripLeadingComments(stmt).trim();
  if (_LOCAL_FUNCTION_RE.test(stripped)) {
    const m2 = new RegExp(`^\\s*local\\s+function\\s+(${_NAME_RE})`).exec(stripped);
    return m2 ? m2[1] : null;
  }
  if (stripped.startsWith('function')) {
    const m2 = new RegExp(`^\\s*function\\s+(${_NAME_RE})`).exec(stripped);
    return m2 ? m2[1] : null;
  }
  return null;
}

function _extractLocalNames(stmt) {
  const stripped = _stripLeadingComments(stmt).trim();
  const m = _LOCAL_DECL_RE.exec(stripped);
  if (!m) return null;
  return m[1].split(',').map((x) => x.trim());
}

function _rewriteLocalFunctionToAssign(stmt) {
  const prefixLen = stmt.length - _stripLeadingComments(stmt).length;
  const commentPart = stmt.slice(0, prefixLen);
  const rest = stmt.slice(prefixLen);
  const m = new RegExp(`^(\\s*)local(\\s+)function(\\s+)(${_NAME_RE})`).exec(rest);
  if (!m) return stmt;
  const name = m[4];
  const before = rest.slice(0, m.index);
  const afterNameEnd = m.index + m[0].length;
  const padLen = 'local'.length + m[2].length + 'function'.length + m[3].length;
  const rewritten = before + m[1] + ' '.repeat(padLen) + name + ' = function' + rest.slice(afterNameEnd);
  return commentPart + rewritten;
}

function _rewriteLocalToAssign(stmt) {
  const prefixLen = stmt.length - _stripLeadingComments(stmt).length;
  const commentPart = stmt.slice(0, prefixLen);
  const rest = stmt.slice(prefixLen);
  const m = _LOCAL_DECL_RE.exec(rest);
  if (!m) return stmt;
  const hasEq = m[2] !== undefined;
  const localPos = rest.indexOf('local', m.index);
  if (hasEq) {
    const endIdx = m.index + m[0].length;
    const rewritten = rest.slice(0, localPos) + '     ' + rest.slice(localPos + 5, endIdx) + rest.slice(endIdx);
    return commentPart + rewritten;
  }
  return commentPart;
}

export function canFlatten(source) {
  const stmts = splitStatementsSimple(source);
  if (stmts.length < 3) return false;
  if (stmts.join('') !== source) return false;
  for (const s of stmts) {
    if (_isUnsafeStatement(s)) return false;
  }
  return true;
}

export function flattenTopLevel(source, rng, genNameFn) {
  if (!canFlatten(source)) return source;

  const rawStmts = splitStatementsSimple(source).filter((s) => s.trim());
  const nStmts = rawStmts.length;

  const forwardNames = [];
  const stmts = [];
  let hasTopReturn = false;
  for (const s of rawStmts) {
    const stripped = s.trim();
    if (stripped.startsWith('return')) hasTopReturn = true;
    const strippedNc = _stripLeadingComments(s).trim();
    if (_LOCAL_FUNCTION_RE.test(strippedNc)) {
      const fname = _extractFunctionName(s);
      if (fname !== null) {
        forwardNames.push(fname);
        stmts.push(_rewriteLocalFunctionToAssign(s));
      } else {
        stmts.push(s);
      }
      continue;
    }
    const names = _extractLocalNames(s);
    if (names !== null) {
      forwardNames.push(...names);
      stmts.push(_rewriteLocalToAssign(s));
    } else {
      stmts.push(s);
    }
  }

  if (hasTopReturn) return source;

  const order = [];
  for (let i = 0; i < nStmts; i++) order.push(i);
  const used = new Set();

  function newSid() {
    while (true) {
      const sid = rng.randint(100000, 999999);
      if (!used.has(sid)) {
        used.add(sid);
        return sid;
      }
    }
  }

  const stateIds = new Map();
  for (let idx = 0; idx < nStmts; idx++) stateIds.set(idx, newSid());
  const exitSid = newSid();

  const nJunk = rng.randint(4, 9);
  const junkSids = [];
  for (let i = 0; i < nJunk; i++) junkSids.push(newSid());

  function nextStateAfter(pos) {
    if (pos + 1 < nStmts) return stateIds.get(order[pos + 1]);
    return exitSid;
  }

  const smVar = genNameFn();
  const junkVarPrefix = genNameFn();

  const branches = [];
  for (let pos = 0; pos < order.length; pos++) {
    const idx = order[pos];
    branches.push([stateIds.get(idx), stmts[idx], nextStateAfter(pos)]);
  }
  rng.shuffle(branches);

  const lines = [];
  if (forwardNames.length > 0) {
    const seen = [];
    const seenSet = new Set();
    for (const nm of forwardNames) {
      if (!seenSet.has(nm)) {
        seenSet.add(nm);
        seen.push(nm);
      }
    }
    lines.push(`local ${seen.join(',')} `);
  }
  lines.push(`local ${smVar}=${stateIds.get(order[0])} `);
  lines.push(`while ${smVar}~=${exitSid} do `);

  let first = true;
  for (const [sid, stmtText, nxt] of branches) {
    const kw = first ? 'if' : 'elseif';
    first = false;
    lines.push(`${kw} ${smVar}==${sid} then `);
    lines.push(stmtText);
    lines.push(` ${smVar}=${nxt} `);
  }

  const fakeTargetPool = [];
  for (let i = 0; i < nStmts; i++) fakeTargetPool.push(stateIds.get(i));
  fakeTargetPool.push(exitSid);

  for (const jsid of junkSids) {
    const fakeNext = rng.choice(fakeTargetPool);
    const junkVal = rng.randint(0, 0x7FFFFFFF);
    lines.push(`elseif ${smVar}==${jsid} then `);
    lines.push(`local ${junkVarPrefix}${jsid}=${junkVal} `);
    if (rng.random() < 0.5) {
      lines.push(`if ${junkVarPrefix}${jsid}==${junkVal + 1} then ${smVar}=${fakeNext} else ${smVar}=${fakeNext} end `);
    } else {
      lines.push(`${smVar}=${fakeNext} `);
    }
  }

  lines.push('else break end ');
  lines.push('end ');
  return lines.join('');
}
