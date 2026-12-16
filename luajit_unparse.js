import { tokenize, Parser } from './luajit_ast.js';

let _labelCounter = 0;
function nextLabelId() {
  _labelCounter += 1;
  return _labelCounter;
}

export class Ctx {
  constructor() {
    this.loop_labels = [];
  }
}

function _ctx(ctx) {
  return ctx === null || ctx === undefined ? new Ctx() : ctx;
}

function _quote(s) {
  const out = ['"'];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"') out.push('\\"');
    else if (ch === '\\') out.push('\\\\');
    else if (ch === '\n') out.push('\\n');
    else if (ch === '\t') out.push('\\t');
    else if (ch === '\r') out.push('\\r');
    else out.push(ch);
  }
  out.push('"');
  return out.join('');
}

const _ISTRING_ESC_MAP = {
  n: '\n', t: '\t', r: '\r', '\\': '\\',
  '"': '"', "'": "'", a: '\x07', b: '\b', f: '\f', v: '\v',
  '{': '{', '}': '}', '`': '`',
};

function _splitIstring(raw) {
  const inner = raw.slice(1, -1);
  const parts = [];
  let buf = [];
  let i = 0;
  const n = inner.length;
  while (i < n) {
    const c = inner[i];
    if (c === '\\' && i + 1 < n) {
      const esc = inner[i + 1];
      if (esc >= '0' && esc <= '9') {
        const j = i + 1;
        let k = j;
        while (k < n && k - j < 3 && inner[k] >= '0' && inner[k] <= '9') k += 1;
        buf.push(String.fromCharCode(Number.parseInt(inner.slice(j, k), 10)));
        i = k;
        continue;
      }
      if (esc === 'x' && i + 3 < n) {
        buf.push(String.fromCharCode(Number.parseInt(inner.slice(i + 2, i + 4), 16)));
        i += 4;
        continue;
      }
      buf.push(_ISTRING_ESC_MAP[esc] ?? esc);
      i += 2;
      continue;
    }
    if (c === '{') {
      if (buf.length > 0) {
        parts.push(['lit', buf.join('')]);
        buf = [];
      }
      let depth = 1;
      let j = i + 1;
      while (j < n && depth > 0) {
        if (inner[j] === '{') depth += 1;
        else if (inner[j] === '}') {
          depth -= 1;
          if (depth === 0) break;
        }
        j += 1;
      }
      parts.push(['expr', inner.slice(i + 1, j)]);
      i = j + 1;
      continue;
    }
    buf.push(c);
    i += 1;
  }
  if (buf.length > 0) {
    parts.push(['lit', buf.join('')]);
  }
  return parts;
}

function _desugarIstring(raw, ctx) {
  const parts = _splitIstring(raw);
  const pieces = [];
  for (const [kind, text] of parts) {
    if (kind === 'lit') {
      if (text) pieces.push(_quote(text));
    } else {
      const subTokens = tokenize(text);
      const subExpr = new Parser(subTokens).parseExpr();
      pieces.push('tostring(' + unparseExpr(subExpr, ctx) + ')');
    }
  }
  if (pieces.length === 0) return '""';
  return '(' + pieces.join('..') + ')';
}

export function unparseExpr(e, ctx = null) {
  ctx = _ctx(ctx);
  const t = e.type;
  if (t === 'Number') return e.raw;
  if (t === 'String') return e.raw ? e.raw : _quote(e.value);
  if (t === 'IString') return _desugarIstring(e.raw, ctx);
  if (t === 'Nil') return 'nil';
  if (t === 'True') return 'true';
  if (t === 'False') return 'false';
  if (t === 'Vararg') return '...';
  if (t === 'Name') return e.name;
  if (t === 'Paren') return '(' + unparseExpr(e.expr, ctx) + ')';
  if (t === 'Binop') {
    const op = e.op;
    if (op === '//') {
      return 'math.floor((' + unparseExpr(e.left, ctx) + ')/(' + unparseExpr(e.right, ctx) + '))';
    }
    return unparseExpr(e.left, ctx) + ' ' + op + ' ' + unparseExpr(e.right, ctx);
  }
  if (t === 'Unop') {
    const sp = (e.op === 'not' || e.op === '-') ? ' ' : '';
    return e.op + sp + unparseExpr(e.operand, ctx);
  }
  if (t === 'Index') {
    if (e.dot) return unparseExpr(e.obj, ctx) + '.' + e.key.value;
    return unparseExpr(e.obj, ctx) + '[' + unparseExpr(e.key, ctx) + ']';
  }
  if (t === 'Call') return unparseExpr(e.fn, ctx) + '(' + e.args.map((a) => unparseExpr(a, ctx)).join(',') + ')';
  if (t === 'MethodCall') return unparseExpr(e.obj, ctx) + ':' + e.method + '(' + e.args.map((a) => unparseExpr(a, ctx)).join(',') + ')';
  if (t === 'FunctionExpr') {
    const params = e.params.slice();
    if (e.vararg) params.push('...');
    return 'function(' + params.join(',') + ') ' + unparseBlock(e.body, new Ctx()) + ' end';
  }
  if (t === 'Table') {
    const parts = [];
    for (const f of e.fields) {
      if (f.kind === 'item') parts.push(unparseExpr(f.value, ctx));
      else if (f.kind === 'named') parts.push(f.key.value + '=' + unparseExpr(f.value, ctx));
      else parts.push('[' + unparseExpr(f.key, ctx) + ']=' + unparseExpr(f.value, ctx));
    }
    return '{' + parts.join(',') + '}';
  }
  throw new Error(`unknown expr node ${t}`);
}

function _emitLoop(ctx, head, body, tail) {
  const label = `__cont_${nextLabelId()}`;
  ctx.loop_labels.push(label);
  let inner;
  try {
    inner = unparseBlock(body, ctx);
  } finally {
    ctx.loop_labels.pop();
  }
  return head + inner + ` ::${label}:: ` + tail;
}

export function unparseStmt(s, ctx = null) {
  ctx = _ctx(ctx);
  const t = s.type;
  if (t === 'Local') {
    let head = 'local ' + s.names.join(',');
    if (s.values && s.values.length > 0) {
      head += ' =' + s.values.map((v) => unparseExpr(v, ctx)).join(',');
    }
    return head + ' ';
  }
  if (t === 'LocalFunction') {
    const params = s.params.slice();
    if (s.vararg) params.push('...');
    return `local function ${s.name}(` + params.join(',') + ') ' + unparseBlock(s.body, new Ctx()) + ' end ';
  }
  if (t === 'FunctionStmt') {
    const path = s.path;
    let name;
    let params;
    if (s.is_method) {
      name = path.slice(0, -1).join('.') + ':' + path[path.length - 1];
      params = s.params.slice(1);
    } else {
      name = path.join('.');
      params = s.params;
    }
    if (s.vararg) params = [...params, '...'];
    return `function ${name}(` + params.join(',') + ') ' + unparseBlock(s.body, new Ctx()) + ' end ';
  }
  if (t === 'Assign') {
    const op = s.op;
    if (op !== '=') {
      const baseOp = op.slice(0, -1);
      const targetExpr = unparseExpr(s.targets[0], ctx);
      const valueExpr = unparseExpr(s.values[0], ctx);
      let rhs;
      if (baseOp === '//') {
        rhs = `math.floor((${targetExpr})/(${valueExpr}))`;
      } else {
        rhs = `(${targetExpr})${baseOp}(${valueExpr})`;
      }
      return `${targetExpr}=${rhs} `;
    }
    const targets = s.targets.map((x) => unparseExpr(x, ctx)).join(',');
    const values = s.values.map((v) => unparseExpr(v, ctx)).join(',');
    return `${targets}${op}${values} `;
  }
  if (t === 'ExprStat') return unparseExpr(s.expr, ctx) + ' ';
  if (t === 'Return') {
    if (s.values && s.values.length > 0) return 'return ' + s.values.map((v) => unparseExpr(v, ctx)).join(',') + ' ';
    return 'return ';
  }
  if (t === 'Break') return 'break ';
  if (t === 'Continue') {
    if (ctx.loop_labels.length > 0) {
      return `goto ${ctx.loop_labels[ctx.loop_labels.length - 1]} `;
    }
    return 'goto __cont_unreachable ';
  }
  if (t === 'Goto') return `goto ${s.name} `;
  if (t === 'Label') return `::${s.name}:: `;
  if (t === 'Do') return 'do ' + unparseBlock(s.body, ctx) + ' end ';
  if (t === 'While') {
    const head = `while ${unparseExpr(s.cond, ctx)} do `;
    return _emitLoop(ctx, head, s.body, ' end ');
  }
  if (t === 'Repeat') {
    const label = `__cont_${nextLabelId()}`;
    ctx.loop_labels.push(label);
    let bodySrc;
    try {
      bodySrc = unparseBlock(s.body, ctx);
    } finally {
      ctx.loop_labels.pop();
    }
    const tail = ` ::${label}:: until ${unparseExpr(s.cond, ctx)} `;
    return 'repeat ' + bodySrc + tail;
  }
  if (t === 'NumericFor') {
    const parts = [unparseExpr(s.start, ctx), unparseExpr(s.limit, ctx)];
    if (s.step !== null && s.step !== undefined) parts.push(unparseExpr(s.step, ctx));
    const head = `for ${s.var}=` + parts.join(',') + ' do ';
    return _emitLoop(ctx, head, s.body, ' end ');
  }
  if (t === 'GenericFor') {
    const names = s.names.join(',');
    const iters = s.iters.map((v) => unparseExpr(v, ctx)).join(',');
    const head = `for ${names} in ${iters} do `;
    return _emitLoop(ctx, head, s.body, ' end ');
  }
  if (t === 'If') {
    const out = [`if ${unparseExpr(s.cond, ctx)} then `, unparseBlock(s.body, ctx)];
    for (const [cond, body] of s.elseifs) {
      out.push(` elseif ${unparseExpr(cond, ctx)} then `);
      out.push(unparseBlock(body, ctx));
    }
    if (s.orelse !== null && s.orelse !== undefined) {
      out.push(' else ');
      out.push(unparseBlock(s.orelse, ctx));
    }
    out.push(' end ');
    return out.join('');
  }
  throw new Error(`unknown stmt node ${t}`);
}

export function unparseBlock(stmts, ctx = null) {
  ctx = _ctx(ctx);
  return stmts.map((s) => unparseStmt(s, ctx)).join('');
}

export function unparseChunk(chunk, ctx = null) {
  return unparseBlock(chunk.body, ctx);
}
