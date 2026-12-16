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

export function unparseExpr(e, version = '5.1') {
  const ver = _normalizeVer(version);
  const t = e.type;
  if (t === 'Number') return e.raw;
  if (t === 'String') return e.raw ? e.raw : _quote(e.value);
  if (t === 'Nil') return 'nil';
  if (t === 'True') return 'true';
  if (t === 'False') return 'false';
  if (t === 'Vararg') return '...';
  if (t === 'Name') return e.name;
  if (t === 'Paren') return '(' + unparseExpr(e.expr, version) + ')';
  if (t === 'Binop') {
    const op = e.op;
    if (op === '//' && !verGe(ver, 5, 3)) {
      return 'math.floor((' + unparseExpr(e.left, version) + ')/(' + unparseExpr(e.right, version) + '))';
    }
    return unparseExpr(e.left, version) + ' ' + op + ' ' + unparseExpr(e.right, version);
  }
  if (t === 'Unop') {
    const sp = (e.op === 'not' || e.op === '-') ? ' ' : '';
    return e.op + sp + unparseExpr(e.operand, version);
  }
  if (t === 'Index') {
    if (e.dot) return unparseExpr(e.obj, version) + '.' + e.key.value;
    return unparseExpr(e.obj, version) + '[' + unparseExpr(e.key, version) + ']';
  }
  if (t === 'Call') return unparseExpr(e.fn, version) + '(' + e.args.map((a) => unparseExpr(a, version)).join(',') + ')';
  if (t === 'MethodCall') return unparseExpr(e.obj, version) + ':' + e.method + '(' + e.args.map((a) => unparseExpr(a, version)).join(',') + ')';
  if (t === 'FunctionExpr') {
    const params = e.params.slice();
    if (e.vararg) params.push('...');
    return 'function(' + params.join(',') + ') ' + unparseBlock(e.body, version) + ' end';
  }
  if (t === 'Table') {
    const parts = [];
    for (const f of e.fields) {
      if (f.kind === 'item') parts.push(unparseExpr(f.value, version));
      else if (f.kind === 'named') parts.push(f.key.value + '=' + unparseExpr(f.value, version));
      else parts.push('[' + unparseExpr(f.key, version) + ']=' + unparseExpr(f.value, version));
    }
    return '{' + parts.join(',') + '}';
  }
  throw new Error(`unknown expr node ${t}`);
}

export function unparseStmt(s, version = '5.1') {
  const ver = _normalizeVer(version);
  const t = s.type;
  if (t === 'Local') {
    const names = s.names;
    const attribs = s.attribs || [];
    const parts = [];
    for (let i = 0; i < names.length; i++) {
      if (verGe(ver, 5, 4) && i < attribs.length && attribs[i]) {
        parts.push(`${names[i]}<${attribs[i]}>`);
      } else {
        parts.push(names[i]);
      }
    }
    let head = 'local ' + parts.join(',');
    if (s.values && s.values.length > 0) {
      head += ' =' + s.values.map((v) => unparseExpr(v, version)).join(',');
    }
    return head + ' ';
  }
  if (t === 'LocalFunction') {
    const params = s.params.slice();
    if (s.vararg) params.push('...');
    return `local function ${s.name}(` + params.join(',') + ') ' + unparseBlock(s.body, version) + ' end ';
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
    return `function ${name}(` + params.join(',') + ') ' + unparseBlock(s.body, version) + ' end ';
  }
  if (t === 'Assign') {
    const targets = s.targets.map((x) => unparseExpr(x, version)).join(',');
    const values = s.values.map((v) => unparseExpr(v, version)).join(',');
    return `${targets}${s.op}${values} `;
  }
  if (t === 'ExprStat') return unparseExpr(s.expr, version) + ' ';
  if (t === 'Return') {
    if (s.values && s.values.length > 0) return 'return ' + s.values.map((v) => unparseExpr(v, version)).join(',') + ' ';
    return 'return ';
  }
  if (t === 'Break') return 'break ';
  if (t === 'Goto') return `goto ${s.name} `;
  if (t === 'Label') return `::${s.name}:: `;
  if (t === 'Do') return 'do ' + unparseBlock(s.body, version) + ' end ';
  if (t === 'While') return `while ${unparseExpr(s.cond, version)} do ` + unparseBlock(s.body, version) + ' end ';
  if (t === 'Repeat') return 'repeat ' + unparseBlock(s.body, version) + ` until ${unparseExpr(s.cond, version)} `;
  if (t === 'NumericFor') {
    const parts = [unparseExpr(s.start, version), unparseExpr(s.limit, version)];
    if (s.step !== null && s.step !== undefined) parts.push(unparseExpr(s.step, version));
    return `for ${s.var}=` + parts.join(',') + ' do ' + unparseBlock(s.body, version) + ' end ';
  }
  if (t === 'GenericFor') {
    const names = s.names.join(',');
    const iters = s.iters.map((v) => unparseExpr(v, version)).join(',');
    return `for ${names} in ${iters} do ` + unparseBlock(s.body, version) + ' end ';
  }
  if (t === 'If') {
    const out = [`if ${unparseExpr(s.cond, version)} then `, unparseBlock(s.body, version)];
    for (const [cond, body] of s.elseifs) {
      out.push(` elseif ${unparseExpr(cond, version)} then `);
      out.push(unparseBlock(body, version));
    }
    if (s.orelse !== null && s.orelse !== undefined) {
      out.push(' else ');
      out.push(unparseBlock(s.orelse, version));
    }
    out.push(' end ');
    return out.join('');
  }
  throw new Error(`unknown stmt node ${t}`);
}

export function unparseBlock(stmts, version = '5.1') {
  return stmts.map((s) => unparseStmt(s, version)).join('');
}

export function unparseChunk(chunk, version = '5.1') {
  return unparseBlock(chunk.body, version);
}
