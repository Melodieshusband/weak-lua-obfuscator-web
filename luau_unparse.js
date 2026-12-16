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

export function unparseExpr(e) {
  const t = e.type;
  if (t === 'Number') return e.raw;
  if (t === 'String') return e.raw ? e.raw : _quote(e.value);
  if (t === 'IString') return e.raw;
  if (t === 'Nil') return 'nil';
  if (t === 'True') return 'true';
  if (t === 'False') return 'false';
  if (t === 'Vararg') return '...';
  if (t === 'Name') return e.name;
  if (t === 'Paren') return '(' + unparseExpr(e.expr) + ')';
  if (t === 'Binop') return unparseExpr(e.left) + ' ' + e.op + ' ' + unparseExpr(e.right);
  if (t === 'Unop') {
    const sp = (e.op === 'not' || e.op === '-') ? ' ' : '';
    return e.op + sp + unparseExpr(e.operand);
  }
  if (t === 'Index') {
    if (e.dot) return unparseExpr(e.obj) + '.' + e.key.value;
    return unparseExpr(e.obj) + '[' + unparseExpr(e.key) + ']';
  }
  if (t === 'Call') return unparseExpr(e.fn) + '(' + e.args.map(unparseExpr).join(',') + ')';
  if (t === 'MethodCall') return unparseExpr(e.obj) + ':' + e.method + '(' + e.args.map(unparseExpr).join(',') + ')';
  if (t === 'FunctionExpr') {
    const params = e.params.slice();
    if (e.vararg) params.push('...');
    return 'function(' + params.join(',') + ') ' + unparseBlock(e.body) + ' end';
  }
  if (t === 'Table') {
    const parts = [];
    for (const f of e.fields) {
      if (f.kind === 'item') parts.push(unparseExpr(f.value));
      else if (f.kind === 'named') parts.push(f.key.value + '=' + unparseExpr(f.value));
      else parts.push('[' + unparseExpr(f.key) + ']=' + unparseExpr(f.value));
    }
    return '{' + parts.join(',') + '}';
  }
  throw new Error(`unknown expr node ${t}`);
}

export function unparseStmt(s) {
  const t = s.type;
  if (t === 'Local') {
    const parts = [];
    for (let i = 0; i < s.names.length; i++) {
      const name = s.names[i];
      const attrib = s.attribs[i];
      parts.push(attrib ? `${name}<${attrib}>` : name);
    }
    let head = 'local ' + parts.join(',');
    if (s.values && s.values.length > 0) {
      head += ' =' + s.values.map(unparseExpr).join(',');
    }
    return head + ' ';
  }
  if (t === 'LocalFunction') {
    const params = s.params.slice();
    if (s.vararg) params.push('...');
    return `local function ${s.name}(` + params.join(',') + ') ' + unparseBlock(s.body) + ' end ';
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
    return `function ${name}(` + params.join(',') + ') ' + unparseBlock(s.body) + ' end ';
  }
  if (t === 'Assign') {
    const targets = s.targets.map(unparseExpr).join(',');
    const values = s.values.map(unparseExpr).join(',');
    return `${targets}${s.op}${values} `;
  }
  if (t === 'ExprStat') return unparseExpr(s.expr) + ' ';
  if (t === 'Return') {
    if (s.values && s.values.length > 0) return 'return ' + s.values.map(unparseExpr).join(',') + ' ';
    return 'return ';
  }
  if (t === 'Break') return 'break ';
  if (t === 'Continue') return 'continue ';
  if (t === 'Goto') return `goto ${s.name} `;
  if (t === 'Label') return `::${s.name}:: `;
  if (t === 'Do') return 'do ' + unparseBlock(s.body) + ' end ';
  if (t === 'While') return `while ${unparseExpr(s.cond)} do ` + unparseBlock(s.body) + ' end ';
  if (t === 'Repeat') return 'repeat ' + unparseBlock(s.body) + ` until ${unparseExpr(s.cond)} `;
  if (t === 'NumericFor') {
    const parts = [unparseExpr(s.start), unparseExpr(s.limit)];
    if (s.step !== null && s.step !== undefined) parts.push(unparseExpr(s.step));
    return `for ${s.var}=` + parts.join(',') + ' do ' + unparseBlock(s.body) + ' end ';
  }
  if (t === 'GenericFor') {
    const names = s.names.join(',');
    const iters = s.iters.map(unparseExpr).join(',');
    return `for ${names} in ${iters} do ` + unparseBlock(s.body) + ' end ';
  }
  if (t === 'If') {
    const out = [`if ${unparseExpr(s.cond)} then `, unparseBlock(s.body)];
    for (const [cond, body] of s.elseifs) {
      out.push(` elseif ${unparseExpr(cond)} then `);
      out.push(unparseBlock(body));
    }
    if (s.orelse !== null && s.orelse !== undefined) {
      out.push(' else ');
      out.push(unparseBlock(s.orelse));
    }
    out.push(' end ');
    return out.join('');
  }
  throw new Error(`unknown stmt node ${t}`);
}

export function unparseBlock(stmts) {
  return stmts.map(unparseStmt).join('');
}

export function unparseChunk(chunk) {
  return unparseBlock(chunk.body);
}
