import { joaat } from './fivem_hash.js';

function _normalizeVer(ver) {
  if (Array.isArray(ver)) return ver;
  if (typeof ver === 'string') {
    let v = ver.toLowerCase();
    if (v.startsWith('lua')) v = v.slice(3);
    const parts = v.split('.');
    if (parts.length >= 2) {
      return [Number.parseInt(parts[0], 10), Number.parseInt(parts[1], 10)];
    }
    if (parts.length === 1 && /^\d+$/.test(parts[0])) {
      if (parts[0].length === 2) {
        return [Number.parseInt(parts[0][0], 10), Number.parseInt(parts[0][1], 10)];
      }
      return [Number.parseInt(parts[0], 10), 0];
    }
  }
  return [5, 1];
}

function verGe(ver, maj, min) {
  return ver[0] > maj || (ver[0] === maj && ver[1] >= min);
}

export const BASE_KEYWORDS = new Set([
  'and', 'break', 'do', 'else', 'elseif', 'end', 'false',
  'for', 'function', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat',
  'return', 'then', 'true', 'until', 'while',
]);

export const BLOCK_END_KW = new Set(['end', 'else', 'elseif', 'until']);

export class Lua5xSyntaxError extends Error {
  constructor(message) {
    super(message);
    this.name = 'Lua5xSyntaxError';
  }
}

export class Token {
  constructor(kind, value, raw = null) {
    this.kind = kind;
    this.value = value;
    this.raw = raw !== null ? raw : value;
  }
}

function isDigit(ch) {
  return ch >= '0' && ch <= '9';
}

function isAlpha(ch) {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
}

function isAlnum(ch) {
  return isAlpha(ch) || isDigit(ch);
}

export function tokenize(src, version = '5.1', fivem = false) {
  const ver = _normalizeVer(version);
  const tokens = [];
  let i = 0;
  const n = src.length;

  function emit(kind, value, raw = null) {
    tokens.push(new Token(kind, value, raw));
  }

  const kwSet = new Set(BASE_KEYWORDS);
  if (verGe(ver, 5, 2)) kwSet.add('goto');

  const escMap = {
    a: '\x07', b: '\b', f: '\f', n: '\n',
    r: '\r', t: '\t', v: '\v', '\\': '\\',
    '"': '"', "'": "'",
  };

  while (i < n) {
    const c = src[i];

    if (c === ' ' || c === '\t' || c === '\r' || c === '\n') {
      i += 1;
      continue;
    }

    if (fivem && c === '`') {
      let j = i + 1;
      while (j < n && src[j] !== '`' && src[j] !== '\n' && src[j] !== '\r') j += 1;
      if (j >= n || src[j] !== '`') throw new Lua5xSyntaxError('unterminated hash literal');
      const content = src.slice(i + 1, j);
      const val = String(joaat(content));
      emit('NUMBER', val, val);
      i = j + 1;
      continue;
    }

    if (c === '-' && i + 1 < n && src[i + 1] === '-') {
      if (i + 3 < n && src[i + 2] === '[' && (src[i + 3] === '[' || src[i + 3] === '=')) {
        const j = i + 2;
        let eqs = 0;
        let k = j + 1;
        while (k < n && src[k] === '=') {
          eqs += 1;
          k += 1;
        }
        if (k < n && src[k] === '[') {
          const close = ']' + '='.repeat(eqs) + ']';
          const pos = src.indexOf(close, k + 1);
          if (pos === -1) throw new Lua5xSyntaxError('unfinished long comment');
          i = pos + close.length;
          continue;
        }
      }
      while (i < n && src[i] !== '\n') i += 1;
      continue;
    }

    if (c === '[' && i + 1 < n && (src[i + 1] === '[' || src[i + 1] === '=')) {
      let eqs = 0;
      let k = i + 1;
      while (k < n && src[k] === '=') {
        eqs += 1;
        k += 1;
      }
      if (k < n && src[k] === '[') {
        const close = ']' + '='.repeat(eqs) + ']';
        let startContent = k + 1;
        if (startContent < n && src[startContent] === '\n') startContent += 1;
        const pos = src.indexOf(close, startContent);
        if (pos === -1) throw new Lua5xSyntaxError('unfinished long string');
        const val = src.slice(startContent, pos);
        const raw = src.slice(i, pos + close.length);
        emit('STRING', val, raw);
        i = pos + close.length;
        continue;
      }
    }

    if (c === '"' || c === "'") {
      const q = c;
      let j = i + 1;
      const buf = [];
      while (j < n && src[j] !== q) {
        const ch = src[j];
        if (ch === '\\') {
          j += 1;
          if (j >= n) throw new Lua5xSyntaxError('unfinished string escape');
          const ec = src[j];
          if (ec === '\n' || ec === '\r') {
            if (ec === '\r' && j + 1 < n && src[j + 1] === '\n') j += 1;
            buf.push('\n');
            j += 1;
            continue;
          }
          if (verGe(ver, 5, 2) && ec === 'z') {
            j += 1;
            while (j < n && ' \t\r\n'.includes(src[j])) j += 1;
            continue;
          }
          if (verGe(ver, 5, 3) && ec === 'u' && j + 1 < n && src[j + 1] === '{') {
            const cb = src.indexOf('}', j + 2);
            if (cb !== -1 && cb - (j + 2) <= 8) {
              const hs = src.slice(j + 2, cb);
              if (hs.length > 0 && /^[0-9a-fA-F]+$/.test(hs)) {
                buf.push(String.fromCodePoint(Number.parseInt(hs, 16)));
                j = cb + 1;
                continue;
              }
            }
          }
          if (verGe(ver, 5, 2) && (ec === 'x' || ec === 'X') && j + 2 < n && /^[0-9a-fA-F]{2}$/.test(src.slice(j + 1, j + 3))) {
            buf.push(String.fromCharCode(Number.parseInt(src.slice(j + 1, j + 3), 16)));
            j += 3;
            continue;
          }
          if (isDigit(ec)) {
            let k = j;
            while (k < n && k - j < 3 && isDigit(src[k])) k += 1;
            buf.push(String.fromCharCode(Number.parseInt(src.slice(j, k), 10)));
            j = k;
            continue;
          }
          buf.push(escMap[ec] ?? ec);
          j += 1;
        } else {
          if (ch === '\r' || ch === '\n') throw new Lua5xSyntaxError('unfinished string literal');
          buf.push(ch);
          j += 1;
        }
      }
      if (j >= n) throw new Lua5xSyntaxError('unterminated string');
      const raw = src.slice(i, j + 1);
      emit('STRING', buf.join(''), raw);
      i = j + 1;
      continue;
    }

    if (isDigit(c) || (c === '.' && i + 1 < n && isDigit(src[i + 1]))) {
      let j = i;
      const twoPrefix = src.slice(i, i + 2);
      if (twoPrefix === '0x' || twoPrefix === '0X') {
        j += 2;
        const validHex = '0123456789abcdefABCDEF';
        if (verGe(ver, 5, 2)) {
          while (j < n && (validHex.includes(src[j]) || '.pP'.includes(src[j]))) {
            if ((src[j] === 'p' || src[j] === 'P') && j + 1 < n && (src[j + 1] === '+' || src[j + 1] === '-')) {
              j += 2;
            } else {
              j += 1;
            }
          }
        } else {
          while (j < n && validHex.includes(src[j])) j += 1;
        }
      } else {
        while (j < n && (isDigit(src[j]) || src[j] === '.')) j += 1;
        if (j < n && (src[j] === 'e' || src[j] === 'E')) {
          j += 1;
          if (j < n && (src[j] === '+' || src[j] === '-')) j += 1;
          while (j < n && isDigit(src[j])) j += 1;
        }
      }
      const val = src.slice(i, j);
      emit('NUMBER', val, val);
      i = j;
      continue;
    }

    if (isAlpha(c) || c === '_') {
      let j = i;
      while (j < n && (isAlnum(src[j]) || src[j] === '_')) j += 1;
      const word = src.slice(i, j);
      const kind = kwSet.has(word) ? 'KW' : 'NAME';
      emit(kind, word, word);
      i = j;
      continue;
    }

    if (verGe(ver, 5, 2) && src.slice(i, i + 2) === '::') {
      emit('OP', '::', '::');
      i += 2;
      continue;
    }

    if (fivem && (src.slice(i, i + 3) === '<<=' || src.slice(i, i + 3) === '>>=')) {
      emit('OP', src.slice(i, i + 3), src.slice(i, i + 3));
      i += 3;
      continue;
    }

    if (verGe(ver, 5, 3) && (src.slice(i, i + 2) === '//' || src.slice(i, i + 2) === '<<' || src.slice(i, i + 2) === '>>')) {
      emit('OP', src.slice(i, i + 2), src.slice(i, i + 2));
      i += 2;
      continue;
    }

    if (src.slice(i, i + 3) === '...') {
      emit('OP', '...', '...');
      i += 3;
      continue;
    }

    const two = src.slice(i, i + 2);
    if (fivem && ['+=', '-=', '*=', '/=', '^=', '&=', '|='].includes(two)) {
      emit('OP', two, two);
      i += 2;
      continue;
    }

    if (['==', '~=', '<=', '>=', '..'].includes(two)) {
      emit('OP', two, two);
      i += 2;
      continue;
    }

    let validSingle = '+-*/%^<>=.~#';
    if (verGe(ver, 5, 3) || fivem) validSingle += '&|';
    if (validSingle.includes(c)) {
      emit('OP', c, c);
      i += 1;
      continue;
    }

    const singleMap = {
      '(': 'LPAREN', ')': 'RPAREN', '[': 'LBRACK', ']': 'RBRACK',
      '{': 'LBRACE', '}': 'RBRACE', ',': 'COMMA', ';': 'SEMI', ':': 'COLON',
    };
    if (singleMap[c]) {
      emit(singleMap[c], c, c);
      i += 1;
      continue;
    }

    throw new Lua5xSyntaxError(`unexpected character ${JSON.stringify(c)} at index ${i}`);
  }

  tokens.push(new Token('EOF', ''));
  return tokens;
}

export function N(type_, kw = {}) {
  return { ...kw, type: type_ };
}

const COMPOUND_OPS = {
  '+=': '+', '-=': '-', '*=': '*', '/=': '/',
  '^=': '^', '&=': '&', '|=': '|', '<<=': '<<', '>>=': '>>',
};

export class Parser {
  constructor(toks, version = '5.1', fivem = false) {
    this.toks = toks;
    this.pos = 0;
    this.ver = _normalizeVer(version);
    this.fivem = fivem;
  }

  peek(offset = 0) {
    const p = this.pos + offset;
    return p < this.toks.length ? this.toks[p] : this.toks[this.toks.length - 1];
  }

  at(kind, value = null) {
    const t = this.peek();
    return t.kind === kind && (value === null || t.value === value);
  }

  advance() {
    const t = this.toks[this.pos];
    if (this.pos < this.toks.length - 1) this.pos += 1;
    return t;
  }

  expect(kind, value = null) {
    const t = this.peek();
    if (t.kind !== kind || (value !== null && t.value !== value)) {
      throw new Lua5xSyntaxError(`expected ${kind} ${JSON.stringify(value)}, got ${t.kind} ${JSON.stringify(t.value)} at pos ${this.pos}`);
    }
    return this.advance();
  }

  opt(kind, value = null) {
    if (this.at(kind, value)) return this.advance();
    return null;
  }

  parseChunk() {
    const body = this.parseBlock();
    this.expect('EOF');
    return N('Chunk', { body });
  }

  parseBlock() {
    const stmts = [];
    while (true) {
      while (this.opt('SEMI')) {}
      const t = this.peek();
      if (t.kind === 'EOF') break;
      if (t.kind === 'KW' && BLOCK_END_KW.has(t.value)) break;
      stmts.push(this.parseStmt());
      if (stmts.length > 0 && stmts[stmts.length - 1].type === 'Return') break;
    }
    return stmts;
  }

  parseStmt() {
    const t = this.peek();
    if (verGe(this.ver, 5, 2) && t.kind === 'OP' && t.value === '::') {
      this.advance();
      const name = this.expect('NAME').value;
      this.expect('OP', '::');
      return N('Label', { name });
    }
    if (t.kind === 'KW') {
      const kw = t.value;
      if (verGe(this.ver, 5, 2) && kw === 'goto') {
        this.advance();
        const name = this.expect('NAME').value;
        return N('Goto', { name });
      }
      if (kw === 'local') return this.parseLocal();
      if (kw === 'if') return this.parseIf();
      if (kw === 'while') return this.parseWhile();
      if (kw === 'do') {
        this.advance();
        const body = this.parseBlock();
        this.expect('KW', 'end');
        return N('Do', { body });
      }
      if (kw === 'for') return this.parseFor();
      if (kw === 'repeat') return this.parseRepeat();
      if (kw === 'function') return this.parseFunctionStmt();
      if (kw === 'return') {
        this.advance();
        let vals = [];
        const nt = this.peek();
        if (!(nt.kind === 'EOF' || (nt.kind === 'KW' && BLOCK_END_KW.has(nt.value)) || nt.kind === 'SEMI')) {
          vals = this.parseExprlist();
        }
        return N('Return', { values: vals });
      }
      if (kw === 'break') {
        this.advance();
        return N('Break');
      }
    }
    return this.parseExprStmt();
  }

  parseLocal() {
    this.expect('KW', 'local');
    if (this.at('KW', 'function')) {
      this.advance();
      const name = this.expect('NAME').value;
      const [params, vararg] = this.parseParams();
      const body = this.parseBlock();
      this.expect('KW', 'end');
      return N('LocalFunction', { name, params, vararg, body });
    }

    const parseLocalItem = () => {
      const name = this.expect('NAME').value;
      let attrib = null;
      if (verGe(this.ver, 5, 4) && this.at('OP', '<')) {
        this.advance();
        attrib = this.expect('NAME').value;
        this.expect('OP', '>');
      }
      return [name, attrib];
    };

    let [n, a] = parseLocalItem();
    const names = [n];
    const attribs = [a];
    while (this.opt('COMMA')) {
      [n, a] = parseLocalItem();
      names.push(n);
      attribs.push(a);
    }
    let values = [];
    if (this.opt('OP', '=')) values = this.parseExprlist();
    return N('Local', { names, attribs, values });
  }

  parseFunctionStmt() {
    this.expect('KW', 'function');
    const path = [this.expect('NAME').value];
    let isMethod = false;
    while (this.opt('OP', '.')) {
      path.push(this.expect('NAME').value);
    }
    if (this.opt('COLON')) {
      path.push(this.expect('NAME').value);
      isMethod = true;
    }
    let [params, vararg] = this.parseParams();
    if (isMethod) params = ['self', ...params];
    const body = this.parseBlock();
    this.expect('KW', 'end');
    return N('FunctionStmt', { path, is_method: isMethod, params, vararg, body });
  }

  parseParams() {
    this.expect('LPAREN');
    const params = [];
    let vararg = false;
    if (!this.at('RPAREN')) {
      while (true) {
        if (this.opt('OP', '...')) {
          vararg = true;
          break;
        }
        params.push(this.expect('NAME').value);
        if (!this.opt('COMMA')) break;
      }
    }
    this.expect('RPAREN');
    return [params, vararg];
  }

  parseIf() {
    this.expect('KW', 'if');
    const cond = this.parseExpr();
    this.expect('KW', 'then');
    const body = this.parseBlock();
    const elseifs = [];
    let orelse = null;
    while (this.at('KW', 'elseif')) {
      this.advance();
      const econd = this.parseExpr();
      this.expect('KW', 'then');
      const ebody = this.parseBlock();
      elseifs.push([econd, ebody]);
    }
    if (this.opt('KW', 'else')) orelse = this.parseBlock();
    this.expect('KW', 'end');
    return N('If', { cond, body, elseifs, orelse });
  }

  parseWhile() {
    this.expect('KW', 'while');
    const cond = this.parseExpr();
    this.expect('KW', 'do');
    const body = this.parseBlock();
    this.expect('KW', 'end');
    return N('While', { cond, body });
  }

  parseRepeat() {
    this.expect('KW', 'repeat');
    const body = this.parseBlock();
    this.expect('KW', 'until');
    const cond = this.parseExpr();
    return N('Repeat', { body, cond });
  }

  parseFor() {
    this.expect('KW', 'for');
    const name = this.expect('NAME').value;
    if (this.opt('OP', '=')) {
      const start = this.parseExpr();
      this.expect('COMMA');
      const limit = this.parseExpr();
      let step = null;
      if (this.opt('COMMA')) step = this.parseExpr();
      this.expect('KW', 'do');
      const body = this.parseBlock();
      this.expect('KW', 'end');
      return N('NumericFor', { var: name, start, limit, step, body });
    }
    const names = [name];
    while (this.opt('COMMA')) names.push(this.expect('NAME').value);
    this.expect('KW', 'in');
    const iters = this.parseExprlist();
    this.expect('KW', 'do');
    const body = this.parseBlock();
    this.expect('KW', 'end');
    return N('GenericFor', { names, iters, body });
  }

  parseExprStmt() {
    const expr = this.parseSuffixedexp();
    if (this.fivem && this.peek().kind === 'OP' && COMPOUND_OPS[this.peek().value]) {
      const tok = this.advance();
      const baseOp = COMPOUND_OPS[tok.value];
      const target = this.exprToTarget(expr);
      const value = this.parseExpr();
      return N('Assign', {
        targets: [target],
        values: [N('Binop', { op: baseOp, left: target, right: value })],
        op: '=',
      });
    }
    if (this.at('OP', '=') || this.at('COMMA')) {
      const targets = [this.exprToTarget(expr)];
      while (this.opt('COMMA')) {
        targets.push(this.exprToTarget(this.parseSuffixedexp()));
      }
      this.expect('OP', '=');
      const values = this.parseExprlist();
      return N('Assign', { targets, values, op: '=' });
    }
    if (expr.type === 'Call' || expr.type === 'MethodCall') {
      return N('ExprStat', { expr });
    }
    throw new Lua5xSyntaxError(`syntax error: unexpected expression statement of type ${expr.type}`);
  }

  exprToTarget(e) {
    if (e.type === 'Name' || e.type === 'Index') return e;
    throw new Lua5xSyntaxError(`invalid assignment target: ${e.type}`);
  }

  parseExprlist() {
    const exprs = [this.parseExpr()];
    while (this.opt('COMMA')) exprs.push(this.parseExpr());
    return exprs;
  }

  parseExpr() {
    return this.parseOr();
  }

  parseOr() {
    let left = this.parseAnd();
    while (this.at('KW', 'or')) {
      this.advance();
      const right = this.parseAnd();
      left = N('Binop', { op: 'or', left, right });
    }
    return left;
  }

  parseAnd() {
    let left = this.parseCmp();
    while (this.at('KW', 'and')) {
      this.advance();
      const right = this.parseCmp();
      left = N('Binop', { op: 'and', left, right });
    }
    return left;
  }

  parseCmp() {
    let left = verGe(this.ver, 5, 3) ? this.parseBor() : this.parseConcat();
    const cmpOps = new Set(['<', '<=', '>', '>=', '==', '~=']);
    while (this.at('OP') && cmpOps.has(this.peek().value)) {
      const op = this.advance().value;
      const right = verGe(this.ver, 5, 3) ? this.parseBor() : this.parseConcat();
      left = N('Binop', { op, left, right });
    }
    return left;
  }

  parseBor() {
    let left = this.parseBxor();
    while (this.at('OP', '|')) {
      const op = this.advance().value;
      const right = this.parseBxor();
      left = N('Binop', { op, left, right });
    }
    return left;
  }

  parseBxor() {
    let left = this.parseBand();
    while (this.at('OP', '~')) {
      const op = this.advance().value;
      const right = this.parseBand();
      left = N('Binop', { op, left, right });
    }
    return left;
  }

  parseBand() {
    let left = this.parseShift();
    while (this.at('OP', '&')) {
      const op = this.advance().value;
      const right = this.parseShift();
      left = N('Binop', { op, left, right });
    }
    return left;
  }

  parseShift() {
    let left = this.parseConcat();
    while (this.at('OP') && (this.peek().value === '<<' || this.peek().value === '>>')) {
      const op = this.advance().value;
      const right = this.parseConcat();
      left = N('Binop', { op, left, right });
    }
    return left;
  }

  parseConcat() {
    const left = this.parseAdd();
    if (this.at('OP', '..')) {
      this.advance();
      const right = this.parseConcat();
      return N('Binop', { op: '..', left, right });
    }
    return left;
  }

  parseAdd() {
    let left = this.parseMul();
    while (this.at('OP') && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.advance().value;
      const right = this.parseMul();
      left = N('Binop', { op, left, right });
    }
    return left;
  }

  parseMul() {
    let left = this.parseUnary();
    const validOps = verGe(this.ver, 5, 3) ? new Set(['*', '/', '%', '//']) : new Set(['*', '/', '%']);
    while (this.at('OP') && validOps.has(this.peek().value)) {
      const op = this.advance().value;
      const right = this.parseUnary();
      left = N('Binop', { op, left, right });
    }
    return left;
  }

  parseUnary() {
    const t = this.peek();
    const unaryOps = verGe(this.ver, 5, 3) ? new Set(['-', '#', '~']) : new Set(['-', '#']);
    if ((t.kind === 'KW' && t.value === 'not') || (t.kind === 'OP' && unaryOps.has(t.value))) {
      this.advance();
      const operand = this.parseUnary();
      return N('Unop', { op: t.value, operand });
    }
    return this.parsePow();
  }

  parsePow() {
    const left = this.parseSimple();
    if (this.at('OP', '^')) {
      this.advance();
      const right = this.parseUnary();
      return N('Binop', { op: '^', left, right });
    }
    return left;
  }

  parseSimple() {
    const t = this.peek();
    if (t.kind === 'NUMBER') {
      this.advance();
      return N('Number', { raw: t.raw });
    }
    if (t.kind === 'STRING') {
      this.advance();
      return N('String', { value: t.value, raw: t.raw });
    }
    if (t.kind === 'KW' && t.value === 'nil') {
      this.advance();
      return N('Nil');
    }
    if (t.kind === 'KW' && t.value === 'true') {
      this.advance();
      return N('True');
    }
    if (t.kind === 'KW' && t.value === 'false') {
      this.advance();
      return N('False');
    }
    if (t.kind === 'OP' && t.value === '...') {
      this.advance();
      return N('Vararg');
    }
    if (t.kind === 'KW' && t.value === 'function') {
      this.advance();
      const [params, vararg] = this.parseParams();
      const body = this.parseBlock();
      this.expect('KW', 'end');
      return N('FunctionExpr', { params, vararg, body });
    }
    if (t.kind === 'LBRACE') return this.parseTable();
    return this.parseSuffixedexp();
  }

  parseSuffixedexp() {
    let expr = this.parsePrimaryexp();
    while (true) {
      if (this.opt('OP', '.')) {
        const name = this.expect('NAME').value;
        expr = N('Index', { obj: expr, key: N('String', { value: name, raw: null }), dot: true });
      } else if (this.opt('LBRACK')) {
        const key = this.parseExpr();
        this.expect('RBRACK');
        expr = N('Index', { obj: expr, key, dot: false });
      } else if (this.opt('COLON')) {
        const method = this.expect('NAME').value;
        const args = this.parseArgs();
        expr = N('MethodCall', { obj: expr, method, args });
      } else if (this.at('LPAREN') || this.at('LBRACE') || this.at('STRING')) {
        const args = this.parseArgs();
        expr = N('Call', { fn: expr, args });
      } else {
        break;
      }
    }
    return expr;
  }

  parsePrimaryexp() {
    const t = this.peek();
    if (t.kind === 'NAME') {
      this.advance();
      return N('Name', { name: t.value });
    }
    if (this.opt('LPAREN')) {
      const e = this.parseExpr();
      this.expect('RPAREN');
      return N('Paren', { expr: e });
    }
    throw new Lua5xSyntaxError(`unexpected symbol in primary expression: ${t.kind} ${JSON.stringify(t.value)}`);
  }

  parseArgs() {
    if (this.opt('LPAREN')) {
      let args = [];
      if (!this.at('RPAREN')) args = this.parseExprlist();
      this.expect('RPAREN');
      return args;
    }
    if (this.at('LBRACE')) return [this.parseTable()];
    if (this.at('STRING')) {
      const t = this.advance();
      return [N('String', { value: t.value, raw: t.raw })];
    }
    throw new Lua5xSyntaxError(`unexpected function call argument token: ${this.peek().kind}`);
  }

  parseTable() {
    this.expect('LBRACE');
    const fields = [];
    while (!this.at('RBRACE')) {
      if (this.opt('LBRACK')) {
        const k = this.parseExpr();
        this.expect('RBRACK');
        this.expect('OP', '=');
        const v = this.parseExpr();
        fields.push(N('TField', { key: k, value: v, kind: 'computed' }));
      } else if (this.at('NAME') && this.peek(1).kind === 'OP' && this.peek(1).value === '=') {
        const name = this.advance().value;
        this.advance();
        const v = this.parseExpr();
        fields.push(N('TField', { key: N('String', { value: name, raw: null }), value: v, kind: 'named' }));
      } else {
        const v = this.parseExpr();
        fields.push(N('TField', { key: null, value: v, kind: 'item' }));
      }
      if (!(this.opt('COMMA') || this.opt('SEMI'))) break;
    }
    this.expect('RBRACE');
    return N('Table', { fields });
  }
}

export function parse(src, version = '5.1', fivem = false) {
  const toks = tokenize(src, version, fivem);
  const p = new Parser(toks, version, fivem);
  return p.parseChunk();
}
