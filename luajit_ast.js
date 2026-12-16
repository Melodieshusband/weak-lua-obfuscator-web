export const KEYWORDS = new Set([
  'and', 'break', 'continue', 'do', 'else', 'elseif', 'end', 'false',
  'for', 'function', 'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat',
  'return', 'then', 'true', 'until', 'while',
]);

export const BLOCK_END_KW = new Set(['end', 'else', 'elseif', 'until']);

export class LuauSyntaxError extends Error {
  constructor(message) {
    super(message);
    this.name = 'LuauSyntaxError';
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

export function tokenize(src, glua = false) {
  const tokens = [];
  let i = 0;
  const n = src.length;

  function emit(kind, value, raw = null) {
    tokens.push(new Token(kind, value, raw));
  }

  const escMap = {
    n: '\n', t: '\t', r: '\r', '\\': '\\',
    '"': '"', "'": "'", '\n': '\n', a: '\x07',
    b: '\b', f: '\f', v: '\v',
  };

  while (i < n) {
    const c = src[i];

    if (c === ' ' || c === '\t' || c === '\r' || c === '\n') {
      i += 1;
      continue;
    }

    if (glua && c === '/' && i + 1 < n && src[i + 1] === '/') {
      i += 2;
      while (i < n && src[i] !== '\n') i += 1;
      continue;
    }

    if (glua && c === '/' && i + 1 < n && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end !== -1 ? end + 2 : n;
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
          const end = src.indexOf(close, k + 1);
          i = end !== -1 ? end + close.length : n;
          continue;
        }
      }
      while (i < n && src[i] !== '\n') i += 1;
      continue;
    }

    if (c === '[' && i + 1 < n && (src[i + 1] === '[' || src[i + 1] === '=')) {
      let j = i + 1;
      let eqs = 0;
      while (j < n && src[j] === '=') {
        eqs += 1;
        j += 1;
      }
      if (j < n && src[j] === '[') {
        let startContent = j + 1;
        if (startContent < n && src[startContent] === '\n') startContent += 1;
        const close = ']' + '='.repeat(eqs) + ']';
        const end = src.indexOf(close, j + 1);
        if (end === -1) throw new LuauSyntaxError('unterminated long string');
        const content = src.slice(startContent, end);
        emit('STRING', content, src.slice(i, end + close.length));
        i = end + close.length;
        continue;
      }
    }

    if (c === '"' || c === "'") {
      const q = c;
      let j = i + 1;
      const buf = [];
      while (j < n && src[j] !== q) {
        if (src[j] === '\\' && j + 1 < n) {
          const esc = src[j + 1];
          if (isDigit(esc)) {
            let k = j + 1;
            while (k < n && k - (j + 1) < 3 && isDigit(src[k])) k += 1;
            buf.push(String.fromCharCode(Number.parseInt(src.slice(j + 1, k), 10)));
            j = k;
            continue;
          } else if (esc === 'x' && j + 3 < n) {
            buf.push(String.fromCharCode(Number.parseInt(src.slice(j + 2, j + 4), 16)));
            j += 4;
            continue;
          } else if (esc === 'z') {
            j += 2;
            while (j < n && ' \t\r\n'.includes(src[j])) j += 1;
            continue;
          } else {
            buf.push(escMap[esc] ?? esc);
            j += 2;
            continue;
          }
        }
        buf.push(src[j]);
        j += 1;
      }
      if (j >= n) throw new LuauSyntaxError('unterminated string');
      const raw = src.slice(i, j + 1);
      emit('STRING', buf.join(''), raw);
      i = j + 1;
      continue;
    }

    if (c === '`') {
      let j = i + 1;
      let depth = 0;
      while (j < n) {
        if (src[j] === '\\' && j + 1 < n) {
          j += 2;
          continue;
        }
        if (src[j] === '{') depth += 1;
        else if (src[j] === '}') depth -= 1;
        else if (src[j] === '`' && depth === 0) break;
        j += 1;
      }
      if (j >= n) throw new LuauSyntaxError('unterminated interpolated string');
      const raw = src.slice(i, j + 1);
      emit('ISTRING', raw, raw);
      i = j + 1;
      continue;
    }

    if (isDigit(c) || (c === '.' && i + 1 < n && isDigit(src[i + 1]))) {
      let j = i;
      const twoPrefix = src.slice(i, i + 2);
      if (twoPrefix === '0x' || twoPrefix === '0X') {
        j += 2;
        while (j < n && '0123456789abcdefABCDEF_'.includes(src[j])) j += 1;
      } else if (twoPrefix === '0b' || twoPrefix === '0B') {
        j += 2;
        while (j < n && '01_'.includes(src[j])) j += 1;
      } else {
        while (j < n && (isDigit(src[j]) || src[j] === '.' || src[j] === '_')) j += 1;
        if (j < n && (src[j] === 'e' || src[j] === 'E')) {
          j += 1;
          if (j < n && (src[j] === '+' || src[j] === '-')) j += 1;
          while (j < n && (isDigit(src[j]) || src[j] === '_')) j += 1;
        }
      }
      emit('NUMBER', src.slice(i, j), src.slice(i, j));
      i = j;
      continue;
    }

    if (isAlpha(c) || c === '_') {
      let j = i;
      while (j < n && (isAlnum(src[j]) || src[j] === '_')) j += 1;
      const word = src.slice(i, j);
      const kind = KEYWORDS.has(word) ? 'KW' : 'NAME';
      emit(kind, word, word);
      i = j;
      continue;
    }

    const three = src.slice(i, i + 3);
    if (three === '...' || three === '..=' || three === '//=') {
      emit('OP', three, three);
      i += 3;
      continue;
    }

    const two = src.slice(i, i + 2);
    if (glua && two === '!=') {
      emit('OP', '~=', two);
      i += 2;
      continue;
    }
    if (glua && two === '&&') {
      emit('KW', 'and', two);
      i += 2;
      continue;
    }
    if (glua && two === '||') {
      emit('KW', 'or', two);
      i += 2;
      continue;
    }

    if (
      two === '==' || two === '~=' || two === '<=' || two === '>=' ||
      two === '..' || two === '//' || two === '::' || two === '<<' ||
      two === '>>' || two === '+=' || two === '-=' || two === '*=' ||
      two === '/=' || two === '%=' || two === '^='
    ) {
      emit('OP', two, two);
      i += 2;
      continue;
    }

    if (glua && c === '!') {
      emit('KW', 'not', c);
      i += 1;
      continue;
    }

    if ('+-*/%^<>=.~#&|'.includes(c)) {
      emit('OP', c, c);
      i += 1;
      continue;
    }

    const singleMap = {
      '(': 'LPAREN', ')': 'RPAREN', '[': 'LBRACK', ']': 'RBRACK',
      '{': 'LBRACE', '}': 'RBRACE', ',': 'COMMA', ';': 'SEMI',
    };
    if (singleMap[c]) {
      emit(singleMap[c], c, c);
      i += 1;
      continue;
    }

    if (c === ':') {
      emit('COLON', ':', ':');
      i += 1;
      continue;
    }

    throw new LuauSyntaxError(`unexpected character ${JSON.stringify(c)} at ${i}`);
  }

  tokens.push(new Token('EOF', ''));
  return tokens;
}

export function N(type_, kw = {}) {
  return { ...kw, type: type_ };
}

export const ASSIGN_OPS = new Set(['=', '+=', '-=', '*=', '/=', '//=', '%=', '^=', '..=']);

export class Parser {
  constructor(tokens) {
    this.toks = tokens;
    this.pos = 0;
  }

  peek(off = 0) {
    const p = this.pos + off;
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
      throw new LuauSyntaxError(`expected ${kind} ${JSON.stringify(value)}, got ${t.kind} ${JSON.stringify(t.value)} @ ${this.pos}`);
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
    if (t.kind === 'OP' && t.value === '::') {
      this.advance();
      const name = this.expect('NAME').value;
      this.expect('OP', '::');
      return N('Label', { name });
    }
    if (t.kind === 'KW') {
      const kw = t.value;
      if (kw === 'goto') {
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
      if (kw === 'continue') {
        this.advance();
        return N('Continue');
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
    const names = [this.expect('NAME').value];
    const attribs = [this.parseAttrib()];
    while (this.opt('COMMA')) {
      names.push(this.expect('NAME').value);
      attribs.push(this.parseAttrib());
    }
    let values = [];
    if (this.opt('OP', '=')) {
      values = this.parseExprlist();
    }
    return N('Local', { names, attribs, values });
  }

  parseAttrib() {
    if (this.at('OP', '<')) {
      this.advance();
      const name = this.expect('NAME').value;
      this.expect('OP', '>');
      return name;
    }
    return null;
  }

  parseIf() {
    this.expect('KW', 'if');
    const cond = this.parseExpr();
    this.expect('KW', 'then');
    const body = this.parseBlock();
    const clauses = [];
    let elseBody = null;
    while (this.at('KW', 'elseif')) {
      this.advance();
      const c2 = this.parseExpr();
      this.expect('KW', 'then');
      const b2 = this.parseBlock();
      clauses.push([c2, b2]);
    }
    if (this.opt('KW', 'else')) {
      elseBody = this.parseBlock();
    }
    this.expect('KW', 'end');
    return N('If', { cond, body, elseifs: clauses, orelse: elseBody });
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
    const first = this.expect('NAME').value;
    if (this.opt('OP', '=')) {
      const start = this.parseExpr();
      this.expect('COMMA');
      const limit = this.parseExpr();
      let step = null;
      if (this.opt('COMMA')) step = this.parseExpr();
      this.expect('KW', 'do');
      const body = this.parseBlock();
      this.expect('KW', 'end');
      return N('NumericFor', { var: first, start, limit, step, body });
    }
    const names = [first];
    while (this.opt('COMMA')) {
      names.push(this.expect('NAME').value);
    }
    this.expect('KW', 'in');
    const iters = this.parseExprlist();
    this.expect('KW', 'do');
    const body = this.parseBlock();
    this.expect('KW', 'end');
    return N('GenericFor', { names, iters, body });
  }

  parseFunctionStmt() {
    this.expect('KW', 'function');
    const path = [this.expect('NAME').value];
    let isMethod = false;
    while (this.at('OP', '.')) {
      this.advance();
      path.push(this.expect('NAME').value);
    }
    if (this.at('COLON')) {
      this.advance();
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
        if (this.at('OP', '...')) {
          this.advance();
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

  parseExprStmt() {
    const expr = this.parseSuffixedexp();
    const t = this.peek();
    if (t.kind === 'COMMA' || (t.kind === 'OP' && ASSIGN_OPS.has(t.value))) {
      const targets = [expr];
      while (this.opt('COMMA')) {
        targets.push(this.parseSuffixedexp());
      }
      const op = this.expect('OP').value;
      if (!ASSIGN_OPS.has(op)) {
        throw new LuauSyntaxError(`expected assignment operator, got ${JSON.stringify(op)}`);
      }
      const values = this.parseExprlist();
      return N('Assign', { targets, values, op });
    }
    if (expr.type !== 'Call' && expr.type !== 'MethodCall') {
      throw new LuauSyntaxError(`syntax error, unexpected expression stmt ${expr.type}`);
    }
    return N('ExprStat', { expr });
  }

  parseExprlist() {
    const exprs = [this.parseExpr()];
    while (this.opt('COMMA')) {
      exprs.push(this.parseExpr());
    }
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
    let left = this.parseBor();
    const cmpOps = new Set(['<', '<=', '>', '>=', '==', '~=']);
    while (this.at('OP') && cmpOps.has(this.peek().value)) {
      const op = this.advance().value;
      const right = this.parseBor();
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
    const mulOps = new Set(['*', '/', '%', '//']);
    while (this.at('OP') && mulOps.has(this.peek().value)) {
      const op = this.advance().value;
      const right = this.parseUnary();
      left = N('Binop', { op, left, right });
    }
    return left;
  }

  parseUnary() {
    const t = this.peek();
    if ((t.kind === 'KW' && t.value === 'not') || (t.kind === 'OP' && (t.value === '-' || t.value === '#' || t.value === '~'))) {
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
    if (t.kind === 'ISTRING') {
      this.advance();
      return N('IString', { raw: t.raw });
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
    if (t.kind === 'LBRACE') {
      return this.parseTable();
    }
    return this.parseSuffixedexp();
  }

  parsePrimaryexp() {
    const t = this.peek();
    if (t.kind === 'NAME') {
      this.advance();
      return N('Name', { name: t.value });
    }
    if (t.kind === 'LPAREN') {
      this.advance();
      const e = this.parseExpr();
      this.expect('RPAREN');
      return N('Paren', { expr: e });
    }
    throw new LuauSyntaxError(`unexpected token in expr ${t.kind} ${JSON.stringify(t.value)}`);
  }

  parseSuffixedexp() {
    let e = this.parsePrimaryexp();
    while (true) {
      const t = this.peek();
      if (t.kind === 'OP' && t.value === '.') {
        this.advance();
        const name = this.expect('NAME').value;
        e = N('Index', { obj: e, key: N('String', { value: name, raw: null }), dot: true });
        continue;
      }
      if (t.kind === 'LBRACK') {
        this.advance();
        const idx = this.parseExpr();
        this.expect('RBRACK');
        e = N('Index', { obj: e, key: idx, dot: false });
        continue;
      }
      if (t.kind === 'COLON') {
        this.advance();
        const name = this.expect('NAME').value;
        const args = this.parseCallArgs();
        e = N('MethodCall', { obj: e, method: name, args });
        continue;
      }
      if (t.kind === 'LPAREN' || t.kind === 'STRING' || t.kind === 'LBRACE' || t.kind === 'ISTRING') {
        const args = this.parseCallArgs();
        e = N('Call', { fn: e, args });
        continue;
      }
      break;
    }
    return e;
  }

  parseCallArgs() {
    const t = this.peek();
    if (t.kind === 'STRING') {
      this.advance();
      return [N('String', { value: t.value, raw: t.raw })];
    }
    if (t.kind === 'ISTRING') {
      this.advance();
      return [N('IString', { raw: t.raw })];
    }
    if (t.kind === 'LBRACE') {
      return [this.parseTable()];
    }
    this.expect('LPAREN');
    let args = [];
    if (!this.at('RPAREN')) {
      args = this.parseExprlist();
    }
    this.expect('RPAREN');
    return args;
  }

  parseTable() {
    this.expect('LBRACE');
    const fields = [];
    while (!this.at('RBRACE')) {
      if (this.at('LBRACK')) {
        this.advance();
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

export function parse(src, glua = false) {
  const toks = tokenize(src, glua);
  const p = new Parser(toks);
  return p.parseChunk();
}
