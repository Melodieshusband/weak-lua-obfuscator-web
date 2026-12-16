import { parse, LuauSyntaxError, N } from './luau_ast.js';
import { unparseBlock } from './luau_unparse.js';
import { parse as luajitParse, LuauSyntaxError as LuajitSyntaxError } from './luajit_ast.js';
import { unparseBlock as luajitUnparseBlock } from './luajit_unparse.js';
import { parse as lua5xParse, Lua5xSyntaxError } from './lua5x_ast.js';
import { unparseBlock as lua5xUnparseBlock } from './lua5x_unparse.js';

export const LOOP_TYPES = new Set(['While', 'Repeat', 'NumericFor', 'GenericFor']);
export const BLOCK_HOLDER_TYPES = new Set([
  'Chunk', 'FunctionExpr', 'FunctionStmt', 'LocalFunction',
  'If', 'While', 'Repeat', 'NumericFor', 'GenericFor', 'Do',
]);

export class FlattenContext {
  constructor(rng, genNameFn, detectVar = null) {
    this.rng = rng;
    this.gen_name_fn = genNameFn;
    this.detect_var = detectVar;
    this._trap_sid = null;
  }

  gen() {
    return this.gen_name_fn(this.rng);
  }

  sid(used) {
    while (true) {
      const v = this.rng.randint(100000, 999999);
      if (!used.has(v)) {
        used.add(v);
        return v;
      }
    }
  }

  getTrapSid(used) {
    if (this.detect_var === null || this.detect_var === undefined) return null;
    if (this._trap_sid === null) {
      this._trap_sid = this.sid(used);
    } else {
      used.add(this._trap_sid);
    }
    return this._trap_sid;
  }
}

export function containsGotoOrLabel(stmts) {
  for (const s of stmts) {
    const t = s.type;
    if (t === 'Goto' || t === 'Label') return true;
    for (const child of iterChildBlocks(s)) {
      if (containsGotoOrLabel(child)) return true;
    }
  }
  return false;
}

export function iterChildBlocks(stmt) {
  const t = stmt.type;
  if (t === 'If') {
    const blocks = [stmt.body];
    for (const [, b] of stmt.elseifs) blocks.push(b);
    if (stmt.orelse !== null && stmt.orelse !== undefined) blocks.push(stmt.orelse);
    return blocks;
  }
  if (t === 'While' || t === 'Repeat' || t === 'NumericFor' || t === 'GenericFor' || t === 'Do') {
    return [stmt.body];
  }
  if (t === 'LocalFunction' || t === 'FunctionStmt') {
    return [stmt.body];
  }
  if (t === 'Local' || t === 'Assign' || t === 'Return') {
    const blocks = [];
    for (const v of stmt.values || []) blocks.push(...iterExprBlocks(v));
    return blocks;
  }
  if (t === 'ExprStat') {
    return iterExprBlocks(stmt.expr);
  }
  return [];
}

export function iterExprBlocks(expr) {
  const t = expr.type;
  if (t === 'FunctionExpr') return [expr.body];
  if (t === 'Call') {
    const blocks = iterExprBlocks(expr.fn);
    for (const a of expr.args) blocks.push(...iterExprBlocks(a));
    return blocks;
  }
  if (t === 'MethodCall') {
    const blocks = iterExprBlocks(expr.obj);
    for (const a of expr.args) blocks.push(...iterExprBlocks(a));
    return blocks;
  }
  if (t === 'Binop') return [...iterExprBlocks(expr.left), ...iterExprBlocks(expr.right)];
  if (t === 'Unop') return iterExprBlocks(expr.operand);
  if (t === 'Paren') return iterExprBlocks(expr.expr);
  if (t === 'Index') {
    const blocks = iterExprBlocks(expr.obj);
    if (!expr.dot) blocks.push(...iterExprBlocks(expr.key));
    return blocks;
  }
  if (t === 'Table') {
    const blocks = [];
    for (const f of expr.fields) {
      if (f.key !== null && f.key !== undefined && f.kind === 'computed') {
        blocks.push(...iterExprBlocks(f.key));
      }
      blocks.push(...iterExprBlocks(f.value));
    }
    return blocks;
  }
  return [];
}

export function walkAndFlattenExpr(expr, ctx) {
  const t = expr.type;
  if (t === 'FunctionExpr') {
    expr.body = flattenBlock(expr.body, ctx, false);
    return;
  }
  if (t === 'Call') {
    walkAndFlattenExpr(expr.fn, ctx);
    for (const a of expr.args) walkAndFlattenExpr(a, ctx);
    return;
  }
  if (t === 'MethodCall') {
    walkAndFlattenExpr(expr.obj, ctx);
    for (const a of expr.args) walkAndFlattenExpr(a, ctx);
    return;
  }
  if (t === 'Binop') {
    walkAndFlattenExpr(expr.left, ctx);
    walkAndFlattenExpr(expr.right, ctx);
    return;
  }
  if (t === 'Unop') {
    walkAndFlattenExpr(expr.operand, ctx);
    return;
  }
  if (t === 'Paren') {
    walkAndFlattenExpr(expr.expr, ctx);
    return;
  }
  if (t === 'Index') {
    walkAndFlattenExpr(expr.obj, ctx);
    if (!expr.dot) walkAndFlattenExpr(expr.key, ctx);
    return;
  }
  if (t === 'Table') {
    for (const f of expr.fields) {
      if (f.key !== null && f.key !== undefined && f.kind === 'computed') {
        walkAndFlattenExpr(f.key, ctx);
      }
      walkAndFlattenExpr(f.value, ctx);
    }
  }
}

export function descendIntoChildrenFirst(stmts, ctx) {
  for (const s of stmts) {
    const t = s.type;
    if (t === 'If') {
      s.body = flattenBlock(s.body, ctx, false);
      const newElseifs = [];
      for (const [cond, b] of s.elseifs) {
        walkAndFlattenExpr(cond, ctx);
        newElseifs.push([cond, flattenBlock(b, ctx, false)]);
      }
      s.elseifs = newElseifs;
      if (s.orelse !== null && s.orelse !== undefined) {
        s.orelse = flattenBlock(s.orelse, ctx, false);
      }
      walkAndFlattenExpr(s.cond, ctx);
    } else if (t === 'While') {
      walkAndFlattenExpr(s.cond, ctx);
      s.body = flattenBlock(s.body, ctx, true);
    } else if (t === 'Repeat') {
      s.body = flattenBlock(s.body, ctx, true);
      walkAndFlattenExpr(s.cond, ctx);
    } else if (t === 'NumericFor') {
      walkAndFlattenExpr(s.start, ctx);
      walkAndFlattenExpr(s.limit, ctx);
      if (s.step !== null && s.step !== undefined) walkAndFlattenExpr(s.step, ctx);
      s.body = flattenBlock(s.body, ctx, true);
    } else if (t === 'GenericFor') {
      for (const it of s.iters) walkAndFlattenExpr(it, ctx);
      s.body = flattenBlock(s.body, ctx, true);
    } else if (t === 'Do') {
      s.body = flattenBlock(s.body, ctx, false);
    } else if (t === 'LocalFunction' || t === 'FunctionStmt') {
      s.body = flattenBlock(s.body, ctx, false);
    } else if (t === 'Local') {
      for (const v of s.values || []) walkAndFlattenExpr(v, ctx);
    } else if (t === 'Assign') {
      for (const v of s.values || []) walkAndFlattenExpr(v, ctx);
      for (const tgt of s.targets || []) walkAndFlattenExpr(tgt, ctx);
    } else if (t === 'ExprStat') {
      walkAndFlattenExpr(s.expr, ctx);
    } else if (t === 'Return') {
      for (const v of s.values || []) walkAndFlattenExpr(v, ctx);
    }
  }
  return stmts;
}

export function stmtContainsOwnBreakOrContinue(stmt) {
  const t = stmt.type;
  if (t === 'Break' || t === 'Continue') return true;
  if (LOOP_TYPES.has(t) || t === 'Do' || t === 'LocalFunction' || t === 'FunctionStmt') return false;
  if (t === 'If') {
    if (stmtListContainsOwnBreakOrContinue(stmt.body)) return true;
    for (const [, b] of stmt.elseifs) {
      if (stmtListContainsOwnBreakOrContinue(b)) return true;
    }
    if (stmt.orelse !== null && stmt.orelse !== undefined) {
      if (stmtListContainsOwnBreakOrContinue(stmt.orelse)) return true;
    }
    return false;
  }
  return false;
}

export function stmtListContainsOwnBreakOrContinue(stmts) {
  return stmts.some(stmtContainsOwnBreakOrContinue);
}

export function rewriteBreakContinue(stmts, flagVar, breakSid, contSid) {
  const out = [];
  for (const s of stmts) {
    const t = s.type;
    if (t === 'Break') {
      out.push(N('Assign', { targets: [N('Name', { name: flagVar })], values: [N('Number', { raw: String(breakSid) })], op: '=' }));
      out.push(N('Break'));
    } else if (t === 'Continue') {
      out.push(N('Assign', { targets: [N('Name', { name: flagVar })], values: [N('Number', { raw: String(contSid) })], op: '=' }));
      out.push(N('Break'));
    } else if (t === 'If') {
      const body = rewriteBreakContinue(s.body, flagVar, breakSid, contSid);
      const elseifs = s.elseifs.map(([c, b]) => [c, rewriteBreakContinue(b, flagVar, breakSid, contSid)]);
      const orelse = s.orelse !== null && s.orelse !== undefined
        ? rewriteBreakContinue(s.orelse, flagVar, breakSid, contSid)
        : null;
      out.push(N('If', { cond: s.cond, body, elseifs, orelse }));
    } else {
      out.push(s);
    }
  }
  return out;
}

export function isUnsafeStmtForFlatten(stmt) {
  const t = stmt.type;
  if (t === 'Goto' || t === 'Label') return true;
  for (const child of iterChildBlocks(stmt)) {
    if (containsGotoOrLabel(child)) return true;
  }
  return false;
}

export function hasMidBlockReturn(stmts) {
  for (let i = 0; i < stmts.length; i++) {
    if (stmts[i].type === 'Return' && i !== stmts.length - 1) return true;
  }
  return false;
}

export function collectLocalNames(stmt) {
  const t = stmt.type;
  if (t === 'Local') return stmt.names.slice();
  if (t === 'LocalFunction') return [stmt.name];
  return [];
}

export function stmtToNonDeclaring(stmt) {
  const t = stmt.type;
  if (t === 'Local') {
    if (!stmt.values || stmt.values.length === 0) return null;
    return N('Assign', {
      targets: stmt.names.map((n) => N('Name', { name: n })),
      values: stmt.values,
      op: '=',
    });
  }
  if (t === 'LocalFunction') {
    const params = stmt.params.slice();
    const fexpr = N('FunctionExpr', { params, vararg: stmt.vararg, body: stmt.body });
    return N('Assign', {
      targets: [N('Name', { name: stmt.name })],
      values: [fexpr],
      op: '=',
    });
  }
  return stmt;
}

export function buildTrapCaseBlock(ctx, smName, trapSid) {
  const rng = ctx.rng;
  const junkA = ctx.gen();
  const junkB = ctx.gen();
  const v1 = rng.randint(1, 999);
  const v2 = rng.randint(1, 999);
  return [
    N('Local', { names: [junkA], attribs: [null], values: [N('Number', { raw: String(v1) })] }),
    N('Local', {
      names: [junkB],
      attribs: [null],
      values: [N('Binop', { op: '+', left: N('Name', { name: junkA }), right: N('Number', { raw: String(v2) }) })],
    }),
    N('Assign', { targets: [smName], values: [N('Number', { raw: String(trapSid) })], op: '=' }),
  ];
}

export const MIN_JUNK = 4;
export const MAX_JUNK_MULT = 2;

export function flattenBlock(stmts, ctx, inLoop) {
  if (stmts.length < 3) return descendIntoChildrenFirst(stmts, ctx);
  if (containsGotoOrLabel(stmts)) return descendIntoChildrenFirst(stmts, ctx);
  if (hasMidBlockReturn(stmts)) return descendIntoChildrenFirst(stmts, ctx);

  const hasOwnBc = stmtListContainsOwnBreakOrContinue(stmts);
  if (hasOwnBc && !inLoop) return descendIntoChildrenFirst(stmts, ctx);
  const ownBreakContinue = hasOwnBc && inLoop;

  stmts = descendIntoChildrenFirst(stmts, ctx);
  const n = stmts.length;
  if (n < 3) return stmts;

  const used = new Set();
  const rng = ctx.rng;

  const forwardNames = [];
  for (const s of stmts) forwardNames.push(...collectLocalNames(s));

  const smVar = ctx.gen();
  const flagVar = ownBreakContinue ? ctx.gen() : null;

  const stateIds = [];
  for (let i = 0; i < n; i++) stateIds.push(ctx.sid(used));
  const exitSid = ctx.sid(used);
  const breakSid = ownBreakContinue ? ctx.sid(used) : null;
  const contSid = ownBreakContinue ? ctx.sid(used) : null;

  const caseBlocks = [];
  for (const s of stmts) {
    const nd = stmtToNonDeclaring(s);
    if (nd === null) {
      caseBlocks.push([]);
      continue;
    }
    if (ownBreakContinue) {
      caseBlocks.push(rewriteBreakContinue([nd], flagVar, breakSid, contSid));
    } else {
      caseBlocks.push([nd]);
    }
  }

  const smName = N('Name', { name: smVar });
  const displayOrder = [];
  for (let i = 0; i < n; i++) displayOrder.push(i);
  rng.shuffle(displayOrder);

  function nextStateAfter(idx) {
    if (idx + 1 < n) return stateIds[idx + 1];
    return exitSid;
  }

  const nJunk = Math.max(MIN_JUNK, rng.randint(n, n * MAX_JUNK_MULT));
  const junkSids = [];
  for (let i = 0; i < nJunk; i++) junkSids.push(ctx.sid(used));
  const junkVar = ctx.gen();

  const trapSid = ctx.getTrapSid(used);
  const allTargetSids = [...stateIds, exitSid];

  let firstCond = null;
  let firstBody = null;
  const elseifs = [];
  for (const idx of displayOrder) {
    const sid = stateIds[idx];
    const nxt = nextStateAfter(idx);
    const blk = caseBlocks[idx].slice();
    const endsFlow = blk.length > 0 && (blk[blk.length - 1].type === 'Return' || blk[blk.length - 1].type === 'Break');
    if (!endsFlow) {
      if (trapSid !== null) {
        blk.push(N('If', {
          cond: N('Name', { name: ctx.detect_var }),
          body: [N('Assign', { targets: [smName], values: [N('Number', { raw: String(trapSid) })], op: '=' })],
          elseifs: [],
          orelse: [N('Assign', { targets: [smName], values: [N('Number', { raw: String(nxt) })], op: '=' })],
        }));
      } else {
        blk.push(N('Assign', { targets: [smName], values: [N('Number', { raw: String(nxt) })], op: '=' }));
      }
    }
    const cond = N('Binop', { op: '==', left: smName, right: N('Number', { raw: String(sid) }) });
    if (firstCond === null) {
      firstCond = cond;
      firstBody = blk;
    } else {
      elseifs.push([cond, blk]);
    }
  }

  for (const jsid of junkSids) {
    const fakeNext = rng.choice(allTargetSids);
    const junkVal = rng.randint(0, 0x7FFFFFFF);
    const cond = N('Binop', { op: '==', left: smName, right: N('Number', { raw: String(jsid) }) });
    const blk = [
      N('Local', { names: [`${junkVar}${jsid}`], attribs: [null], values: [N('Number', { raw: String(junkVal) })] }),
      N('Assign', { targets: [smName], values: [N('Number', { raw: String(fakeNext) })], op: '=' }),
    ];
    elseifs.push([cond, blk]);
  }

  if (trapSid !== null) {
    const trapCond = N('Binop', { op: '==', left: smName, right: N('Number', { raw: String(trapSid) }) });
    const trapBlk = buildTrapCaseBlock(ctx, smName, trapSid);
    elseifs.push([trapCond, trapBlk]);
  }

  const ifNode = N('If', { cond: firstCond, body: firstBody, elseifs, orelse: null });
  const result = [];
  if (forwardNames.length > 0) {
    const seen = [];
    const seenSet = new Set();
    for (const nm of forwardNames) {
      if (!seenSet.has(nm)) {
        seenSet.add(nm);
        seen.push(nm);
      }
    }
    result.push(N('Local', { names: seen, attribs: new Array(seen.length).fill(null), values: [] }));
  }

  if (ownBreakContinue) {
    result.push(N('Local', { names: [flagVar], attribs: [null], values: [] }));
  }

  result.push(N('Local', { names: [smVar], attribs: [null], values: [N('Number', { raw: String(stateIds[0]) })] }));

  const whileCond = N('Binop', { op: '~=', left: smName, right: N('Number', { raw: String(exitSid) }) });
  result.push(N('While', { cond: whileCond, body: [ifNode] }));

  if (ownBreakContinue) {
    const brkCond = N('Binop', { op: '==', left: N('Name', { name: flagVar }), right: N('Number', { raw: String(breakSid) }) });
    result.push(N('If', { cond: brkCond, body: [N('Break')], elseifs: [], orelse: null }));
  }

  return result;
}

export function flattenSource(source, rng, genNameFn, detectVar = null, target = 'luau') {
  let parseFn;
  let unparseFn;
  if (target === 'luajit') {
    parseFn = (s) => luajitParse(s);
    unparseFn = (b) => luajitUnparseBlock(b);
  } else if (target === 'glua') {
    parseFn = (s) => luajitParse(s, true);
    unparseFn = (b) => luajitUnparseBlock(b);
  } else if (target === 'lua51' || target === 'lua52' || target === 'lua53' || target === 'lua54' || target === 'lua55') {
    const vStr = target.length === 5 ? `${target.slice(3, 4)}.${target.slice(4)}` : '5.1';
    parseFn = (s) => lua5xParse(s, vStr);
    unparseFn = (b) => lua5xUnparseBlock(b, vStr);
  } else if (target === 'fivem') {
    parseFn = (s) => lua5xParse(s, '5.4', true);
    unparseFn = (b) => lua5xUnparseBlock(b, '5.4');
  } else {
    parseFn = (s) => parse(s);
    unparseFn = (b) => unparseBlock(b);
  }

  let chunk;
  try {
    chunk = parseFn(source);
  } catch (e) {
    if (e instanceof LuauSyntaxError || e instanceof LuajitSyntaxError || e instanceof Lua5xSyntaxError) {
      return null;
    }
    throw e;
  }

  const ctx = new FlattenContext(rng, genNameFn, detectVar);
  try {
    chunk.body = flattenBlock(chunk.body, ctx, false);
  } catch {
    return null;
  }

  try {
    return unparseFn(chunk.body);
  } catch {
    return null;
  }
}
