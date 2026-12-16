import { Buf as Buffer } from './compat.js';
import { makeOpmap, pickOp, flattenOpValues } from './vm_opcodes.js';
import * as mltn from './mltn.js';
import * as mld from './mld.js';
import { joaat } from './fivem_hash.js';
import { choice } from './rng.js';
import { flattenBytecode, flattenBytecodeFull } from './bytecode_cff.js';

export const _DEFAULT_OPMAP = makeOpmap();

export function _getOp(name, opmap = null) {
  const m = opmap !== null ? opmap : _DEFAULT_OPMAP;
  return pickOp(m, name);
}

export function _hiddenStrLit(text, rng) {
  const shift = rng.randint(1, 250);
  const raw = Buffer.from(text, 'utf8');
  const codes = [];
  for (let i = 0; i < raw.length; i++) {
    codes.push(String((raw[i] + shift) % 256));
  }
  return (
    `(function() local s=${shift} local c={${codes.join(',')}} local t={} ` +
    `for i=1,#c do t[i]=string.char((c[i]-s)%256) end ` +
    `return table.concat(t) end)()`
  );
}

export let OP_LOAD_CONST = _DEFAULT_OPMAP.LOAD_CONST;
export let OP_LOAD_VAR = _DEFAULT_OPMAP.LOAD_VAR;
export let OP_SET_VAR = _DEFAULT_OPMAP.SET_VAR;
export let OP_LOAD_GLOBAL = _DEFAULT_OPMAP.LOAD_GLOBAL;
export let OP_SET_GLOBAL = _DEFAULT_OPMAP.SET_GLOBAL;
export let OP_LOAD_UPVAL = _DEFAULT_OPMAP.LOAD_UPVAL;
export let OP_SET_UPVAL = _DEFAULT_OPMAP.SET_UPVAL;
export let OP_GET_TABLE = _DEFAULT_OPMAP.GET_TABLE;
export let OP_SET_TABLE = _DEFAULT_OPMAP.SET_TABLE;
export let OP_NEW_TABLE = _DEFAULT_OPMAP.NEW_TABLE;
export let OP_SET_LIST = _DEFAULT_OPMAP.SET_LIST;
export let OP_SET_LIST_MULTI = _DEFAULT_OPMAP.SET_LIST_MULTI;
export let OP_GET_FIELD = _DEFAULT_OPMAP.GET_FIELD;
export let OP_SET_FIELD = _DEFAULT_OPMAP.SET_FIELD;
export let OP_ADD = _DEFAULT_OPMAP.ADD;
export let OP_SUB = _DEFAULT_OPMAP.SUB;
export let OP_MUL = _DEFAULT_OPMAP.MUL;
export let OP_DIV = _DEFAULT_OPMAP.DIV;
export let OP_MOD = _DEFAULT_OPMAP.MOD;
export let OP_POW = _DEFAULT_OPMAP.POW;
export let OP_CONCAT = _DEFAULT_OPMAP.CONCAT;
export let OP_UNM = _DEFAULT_OPMAP.UNM;
export let OP_LEN = _DEFAULT_OPMAP.LEN;
export let OP_NOT = _DEFAULT_OPMAP.NOT;
export let OP_AND = _DEFAULT_OPMAP.AND;
export let OP_OR = _DEFAULT_OPMAP.OR;
export let OP_IDIV = _DEFAULT_OPMAP.IDIV;
export let OP_BAND = _DEFAULT_OPMAP.BAND;
export let OP_BOR = _DEFAULT_OPMAP.BOR;
export let OP_BXOR = _DEFAULT_OPMAP.BXOR;
export let OP_BNOT = _DEFAULT_OPMAP.BNOT;
export let OP_SHL = _DEFAULT_OPMAP.SHL;
export let OP_SHR = _DEFAULT_OPMAP.SHR;
export let OP_EQ = _DEFAULT_OPMAP.EQ;
export let OP_NE = _DEFAULT_OPMAP.NE;
export let OP_LT = _DEFAULT_OPMAP.LT;
export let OP_LE = _DEFAULT_OPMAP.LE;
export let OP_GT = _DEFAULT_OPMAP.GT;
export let OP_GE = _DEFAULT_OPMAP.GE;
export let OP_JUMP = _DEFAULT_OPMAP.JUMP;
export let OP_JUMP_FALSE = _DEFAULT_OPMAP.JUMP_FALSE;
export let OP_JUMP_TRUE = _DEFAULT_OPMAP.JUMP_TRUE;
export let OP_JUMP_FALSE_NK = _DEFAULT_OPMAP.JUMP_FALSE_NK;
export let OP_JUMP_TRUE_NK = _DEFAULT_OPMAP.JUMP_TRUE_NK;
export let OP_JUMP_REG = _DEFAULT_OPMAP.JUMP_REG;
export let OP_CALL = _DEFAULT_OPMAP.CALL;
export let OP_CALL_METHOD = _DEFAULT_OPMAP.CALL_METHOD;
export let OP_RETURN = _DEFAULT_OPMAP.RETURN;
export let OP_RETURN_NONE = _DEFAULT_OPMAP.RETURN_NONE;
export let OP_VARARG = _DEFAULT_OPMAP.VARARG;
export let OP_CLOSURE = _DEFAULT_OPMAP.CLOSURE;
export let OP_CLOSE_UPVAL = _DEFAULT_OPMAP.CLOSE_UPVAL;
export let OP_FOR_PREP = _DEFAULT_OPMAP.FOR_PREP;
export let OP_FOR_LOOP = _DEFAULT_OPMAP.FOR_LOOP;
export let OP_TFOR_CALL = _DEFAULT_OPMAP.TFOR_CALL;
export let OP_TFOR_LOOP = _DEFAULT_OPMAP.TFOR_LOOP;
export let OP_POP = _DEFAULT_OPMAP.POP;
export let OP_DUP = _DEFAULT_OPMAP.DUP;
export let OP_MOVE = _DEFAULT_OPMAP.MOVE;

export const TYPE_NIL = mltn.TYPE_NIL;
export const TYPE_BOOL = mltn.TYPE_BOOL;
export const TYPE_NUMBER = mltn.TYPE_NUMBER;
export const TYPE_STRING = mltn.TYPE_STRING;
export const TYPE_FUNC = mltn.TYPE_FUNC;

export function encodeConst(val) {
  return mltn.encodeConstPlain(val);
}

export class Instruction {
  constructor(op, a = null, b = null, c = null) {
    if (Array.isArray(op)) {
      op = choice(op);
    }
    this.op = op;
    this.a = a;
    this.b = b;
    this.c = c;
  }

  toBytes(encodedOp = null) {
    const realOp = encodedOp !== null ? encodedOp : this.op;
    return Buffer.concat([
      Buffer.from([realOp & 0xFF]),
      mltn.encodeInstructionFields(this.a, this.b, this.c),
    ]);
  }
}

export function rollLcgStep(state) {
  return mltn.rollLcgStep(state);
}

export function encodeOpcodeChain(opList, protoSeed, marker = null) {
  return mltn.encodeOpcodeChain(opList, protoSeed, marker);
}

export let REPEAT_MARKER = null;
export let DICT_MARKER = null;
export let FIELD_DICT_MARKER = null;

export function encodeStreamWithState(values, state, prev) {
  const out = [];
  for (const v of values) {
    const [newState, mask] = mltn.nextByteMask(state, prev);
    state = newState;
    const enc = (v ^ mask) & 0xFF;
    out.push(enc);
    prev = v & 0xFF;
  }
  return [out, state, prev];
}

export const UPVAL_FROM_LOCAL = 0;
export const UPVAL_FROM_UPVAL = 1;

export class FuncProto {
  constructor() {
    this.consts = [];
    this.const_map = new Map();
    this.instructions = [];
    this.protos = [];
    this.params = 0;
    this.is_vararg = false;
    this.upvals = [];
    this._melodie_trap_idx = null;
  }

  add_const(val) {
    let key;
    if (val === null || val === undefined) {
      key = 'nil:null';
    } else if (typeof val === 'boolean') {
      key = `bool:${val}`;
    } else if (typeof val === 'number') {
      key = `num:${Object.is(val, -0) ? '-0' : val}`;
    } else if (typeof val === 'string') {
      key = `str:${val}`;
    } else {
      key = `${typeof val}:${String(val)}`;
    }
    if (this.const_map.has(key)) {
      return this.const_map.get(key);
    }
    const idx = this.consts.length;
    this.consts.push(val === undefined ? null : val);
    this.const_map.set(key, idx);
    return idx;
  }

  emit(op, a = null, b = null, c = null) {
    this.instructions.push(new Instruction(op, a, b, c));
    return this.instructions.length - 1;
  }

  _ensure_melodie_trap(opmap) {
    if (this._melodie_trap_idx !== null) return this._melodie_trap_idx;
    if (!('LOAD_GLOBAL' in opmap) || !('CALL' in opmap) || !('JUMP' in opmap)) {
      this._melodie_trap_idx = null;
      return null;
    }
    const printConst = this.add_const('print');
    const decoyConst = this.add_const(mltn.MELODIE_DECOY);
    for (const d of [
      'MelodieCore_AdminKey_89327498234789',
      'Meloten_RootBypass_BearerToken_v2',
      'flag{melodie_loves_meloten_and_hates_skids}',
      'MelodieSecurity_LicenseOverride_991283',
      'https://api.melodie.network/v1/auth/master-key',
      'MelodieKernel_SuperUser_Token_771829',
    ]) {
      this.add_const(d);
    }
    const rFn = 250;
    const rArg = 251;
    const trapIdx = this.instructions.length;
    this.instructions.push(new Instruction(opmap.LOAD_GLOBAL, rFn, printConst));
    this.instructions.push(new Instruction(opmap.LOAD_CONST, rArg, decoyConst));
    this.instructions.push(new Instruction(opmap.CALL, rFn, 1, 0));
    this.instructions.push(new Instruction(opmap.JUMP, trapIdx));
    this._melodie_trap_idx = trapIdx;
    return trapIdx;
  }

  patch(idx, a = null, b = null) {
    const ins = this.instructions[idx];
    if (a !== null && a !== undefined) ins.a = a;
    if (b !== null && b !== undefined) ins.b = b;
  }

  pc() {
    return this.instructions.length;
  }

  add_upval(kind, index) {
    for (let i = 0; i < this.upvals.length; i++) {
      const [k, idx] = this.upvals[i];
      if (k === kind && idx === index) return i;
    }
    this.upvals.push([kind, index]);
    return this.upvals.length - 1;
  }

  collect_strings(acc) {
    for (const c of this.consts) {
      if (typeof c === 'string') acc.push(c);
    }
    for (const p of this.protos) {
      p.collect_strings(acc);
    }
  }

  serialize(stringIndexMap = null, opmap = null) {
    const trapIdx = opmap !== null ? this._ensure_melodie_trap(opmap) : null;
    const parts = [];
    parts.push(Buffer.from([this.is_vararg ? 1 : 0, this.params & 0xFF]));
    parts.push(mltn.writeUvarint(this.upvals.length));
    for (const [kind, idx] of this.upvals) {
      parts.push(Buffer.from([kind & 0xFF]));
      parts.push(mltn.writeUvarint(idx));
    }
    parts.push(mltn.writeEncUvarint(this.protos.length));
    for (const p of this.protos) {
      const s = p.serialize(stringIndexMap, opmap);
      parts.push(mltn.writeEncUvarint(s.length));
      parts.push(s);
    }
    const constSeed = mltn.genSeed();
    const constBlock = mltn.encodeConstBlock(this.consts, constSeed, stringIndexMap);
    parts.push(mltn.writeEncUvarint(this.consts.length));
    parts.push(Buffer.from([constSeed]));
    parts.push(mltn.writeUvarint(constBlock.length));
    parts.push(constBlock);
    parts.push(mltn.writeEncUvarint(this.instructions.length));
    parts.push(mltn.writeUvarint((trapIdx !== null ? trapIdx : 0xFFFFFFFF) >>> 0));
    const protoSeed = mltn.genSeed();
    parts.push(Buffer.from([protoSeed]));

    const opValues = this.instructions.map((ins) => ins.op);
    const fieldDictMarker = FIELD_DICT_MARKER !== null
      ? FIELD_DICT_MARKER
      : mld.pickFieldDictMarker(opValues);
    const [newOpStream, fieldBytes, fieldDictBody] = mld.encodeInstructionsWithFieldDict(
      this.instructions,
      opValues,
      fieldDictMarker
    );
    parts.push(Buffer.from([fieldDictMarker]));

    const [marker, dictMarker] = (REPEAT_MARKER !== null && DICT_MARKER !== null)
      ? [REPEAT_MARKER, DICT_MARKER]
      : mltn.pickTwoMarkers([...opValues, fieldDictMarker]);
    parts.push(Buffer.from([marker, dictMarker]));

    const rleStream = mltn.rleEncodeOps(newOpStream, marker, dictMarker);
    const atoms = mltn._splitAtoms(rleStream, marker);
    const dictionary = mltn.buildDictionary(atoms);
    const dictEncoded = mltn.dictEncodeAtoms(atoms, dictionary, dictMarker);
    const dictBody = mltn.serializeDictionary(dictionary, marker);

    let state = protoSeed & 0xFF;
    let prev = protoSeed & 0xFF;
    let encOps, encDict, encFdict, encFields;
    [encOps, state, prev] = encodeStreamWithState(dictEncoded, state, prev);
    [encDict, state, prev] = encodeStreamWithState(Array.from(dictBody), state, prev);
    [encFdict, state, prev] = encodeStreamWithState(Array.from(fieldDictBody), state, prev);
    [encFields, state, prev] = encodeStreamWithState(Array.from(fieldBytes), state, prev);

    parts.push(mltn.writeUvarint(encOps.length));
    parts.push(Buffer.from(encOps));
    parts.push(mltn.writeUvarint(encDict.length));
    parts.push(Buffer.from(encDict));
    parts.push(mltn.writeUvarint(encFdict.length));
    parts.push(Buffer.from(encFdict));
    parts.push(mltn.writeUvarint(encFields.length));
    parts.push(Buffer.from(encFields));
    return Buffer.concat(parts);
  }

  serialize_mltn_only(stringIndexMap = null) {
    const parts = [];
    parts.push(Buffer.from([this.is_vararg ? 1 : 0, this.params & 0xFF]));
    parts.push(mltn.writeUvarint(this.upvals.length));
    for (const [kind, idx] of this.upvals) {
      parts.push(Buffer.from([kind & 0xFF]));
      parts.push(mltn.writeUvarint(idx));
    }
    parts.push(mltn.writeEncUvarint(this.protos.length));
    for (const p of this.protos) {
      const s = p.serialize_mltn_only(stringIndexMap);
      parts.push(mltn.writeEncUvarint(s.length));
      parts.push(s);
    }
    const constSeed = mltn.genSeed();
    const constBlock = mltn.encodeConstBlock(this.consts, constSeed, stringIndexMap);
    parts.push(mltn.writeEncUvarint(this.consts.length));
    parts.push(Buffer.from([constSeed]));
    parts.push(mltn.writeUvarint(constBlock.length));
    parts.push(constBlock);
    parts.push(mltn.writeEncUvarint(this.instructions.length));
    const protoSeed = mltn.genSeed();
    parts.push(Buffer.from([protoSeed]));

    const opList = this.instructions.map((ins) => ins.op);
    const [marker, dictMarker] = (REPEAT_MARKER !== null && DICT_MARKER !== null)
      ? [REPEAT_MARKER, DICT_MARKER]
      : mltn.pickTwoMarkers(opList);
    parts.push(Buffer.from([marker, dictMarker]));

    const rleStream = mltn.rleEncodeOps(opList, marker, dictMarker);
    const atoms = mltn._splitAtoms(rleStream, marker);
    const dictionary = mltn.buildDictionary(atoms);
    const dictEncoded = mltn.dictEncodeAtoms(atoms, dictionary, dictMarker);
    const dictBody = mltn.serializeDictionary(dictionary, marker);

    let state = protoSeed & 0xFF;
    let prev = protoSeed & 0xFF;
    let encOps, encDict;
    [encOps, state, prev] = encodeStreamWithState(dictEncoded, state, prev);
    [encDict, state, prev] = encodeStreamWithState(Array.from(dictBody), state, prev);

    parts.push(mltn.writeUvarint(encOps.length));
    parts.push(Buffer.from(encOps));
    parts.push(mltn.writeUvarint(encDict.length));
    parts.push(Buffer.from(encDict));

    for (const ins of this.instructions) {
      parts.push(mltn.encodeInstructionFields(ins.a, ins.b, ins.c));
    }
    return Buffer.concat(parts);
  }

  serialize_legacy() {
    function legacyEncodeConst(val) {
      if (val === null || val === undefined) return Buffer.from([0]);
      if (typeof val === 'boolean') return Buffer.from([1, val ? 1 : 0]);
      if (typeof val === 'number') {
        if (!Object.is(val, -0) && Number.isInteger(val) && Number.isSafeInteger(val)) {
          if (val >= -128 && val <= 127) return Buffer.from([5, val & 0xFF]);
          return Buffer.concat([Buffer.from([8]), mltn.writeUvarint(mltn.zigzagEncode(val))]);
        }
        const b = Buffer.allocUnsafe(8);
        b.writeDoubleLE(val, 0);
        return Buffer.concat([Buffer.from([2]), b]);
      }
      if (typeof val === 'string') {
        const enc = Buffer.from(val, 'utf8');
        const lbuf = Buffer.allocUnsafe(2);
        lbuf.writeUInt16LE(enc.length & 0xFFFF, 0);
        return Buffer.concat([Buffer.from([3]), lbuf, enc]);
      }
      return Buffer.from([0]);
    }

    function legacyInstructionBytes(op, a, b, c) {
      const parts = [Buffer.from([op & 0xFF])];
      for (const v of [a, b, c]) {
        if (v !== null && v !== undefined) {
          const buf = Buffer.allocUnsafe(2);
          buf.writeUInt16LE(v & 0xFFFF, 0);
          parts.push(buf);
        }
      }
      return Buffer.concat(parts);
    }

    function u16(n) {
      const b = Buffer.allocUnsafe(2);
      b.writeUInt16LE(n & 0xFFFF, 0);
      return b;
    }

    function u32(n) {
      const b = Buffer.allocUnsafe(4);
      b.writeUInt32LE(n >>> 0, 0);
      return b;
    }

    const parts = [Buffer.from([this.is_vararg ? 1 : 0, this.params & 0xFF])];
    parts.push(u16(this.upvals.length));
    for (const [kind, idx] of this.upvals) {
      parts.push(Buffer.from([kind & 0xFF]));
      parts.push(u16(idx));
    }
    parts.push(u16(this.protos.length));
    for (const p of this.protos) {
      const s = p.serialize_legacy();
      parts.push(u32(s.length));
      parts.push(s);
    }
    parts.push(u16(this.consts.length));
    for (const c of this.consts) {
      parts.push(legacyEncodeConst(c));
    }
    parts.push(u16(this.instructions.length));
    const protoSeed = mltn.genSeed();
    parts.push(Buffer.from([protoSeed]));
    const encodedOps = mltn.encodeOpcodeChain(
      this.instructions.map((ins) => ins.op),
      protoSeed
    );
    for (let i = 0; i < this.instructions.length; i++) {
      const ins = this.instructions[i];
      parts.push(legacyInstructionBytes(encodedOps[i], ins.a, ins.b, ins.c));
    }
    return Buffer.concat(parts);
  }
}

export class Scope {
  constructor(parent = null, funcBoundary = false) {
    this.parent = parent;
    this.locals = new Map();
    if (parent && !funcBoundary) {
      this.reg_counter = parent.reg_counter;
      this.labels = parent.labels;
      this.gotos = parent.gotos;
    } else {
      this.reg_counter = [0];
      this.labels = new Map();
      this.gotos = [];
    }
    this.func_boundary = funcBoundary;
  }

  alloc(name) {
    const reg = this.reg_counter[0];
    this.reg_counter[0] += 1;
    this.locals.set(name, reg);
    return reg;
  }

  free_to(reg) {
    this.reg_counter[0] = reg;
  }

  resolve_local(name) {
    let s = this;
    while (s !== null) {
      if (s.locals.has(name)) return s.locals.get(name);
      if (s.func_boundary) return null;
      s = s.parent;
    }
    return null;
  }
}

export class Compiler {
  constructor(parent = null) {
    this.proto = new FuncProto();
    this.scope = new Scope(null, true);
    this.parent = parent;
    this.break_patches = [];
    this.continue_patches = [];
    this.captured_regs = new Set();
  }

  child() {
    return new Compiler(this);
  }

  push_scope() {
    this.scope = new Scope(this.scope);
    return this.scope.reg_counter[0];
  }

  pop_scope(savedReg) {
    this.scope = this.scope.parent;
    this.scope.reg_counter[0] = savedReg;
  }

  emit_close_upvals(fromReg) {
    const regs = Array.from(this.captured_regs).filter((r) => r >= fromReg).sort((a, b) => a - b);
    for (const r of regs) {
      this.emit(OP_CLOSE_UPVAL, r);
      this.captured_regs.delete(r);
    }
  }

  resolve(name) {
    const localReg = this.scope.resolve_local(name);
    if (localReg !== null) return ['local', localReg];
    if (this.parent === null) return null;
    const pr = this.parent.resolve(name);
    if (pr === null) return null;
    if (pr[0] === 'local') {
      const idx = this.proto.add_upval(UPVAL_FROM_LOCAL, pr[1]);
      this.parent.captured_regs.add(pr[1]);
      return ['upval', idx];
    }
    if (pr[0] === 'upval') {
      const idx = this.proto.add_upval(UPVAL_FROM_UPVAL, pr[1]);
      return ['upval', idx];
    }
    return null;
  }

  alloc(name = '_') {
    return this.scope.alloc(name);
  }

  free_to(reg) {
    this.scope.free_to(reg);
  }

  K(val) {
    return this.proto.add_const(val);
  }

  emit(op, a = null, b = null, c = null) {
    return this.proto.emit(op, a, b, c);
  }

  patch(idx, a = null, b = null) {
    return this.proto.patch(idx, a, b);
  }

  pc() {
    return this.proto.pc();
  }

  compile_expr_to(node, dst) {
    this._expr(node, dst);
  }

  _expr(node, dst) {
    const t = node.type;
    if (t === 'number' || t === 'string' || t === 'bool') {
      this.emit(OP_LOAD_CONST, dst, this.K(node.value));
    } else if (t === 'nil') {
      this.emit(OP_LOAD_CONST, dst, this.K(null));
    } else if (t === 'vararg') {
      this.emit(OP_VARARG, dst, 1);
    } else if (t === 'var') {
      const r = this.resolve(node.name);
      if (r === null) {
        this.emit(OP_LOAD_GLOBAL, dst, this.K(node.name));
      } else if (r[0] === 'local') {
        if (r[1] !== dst) this.emit(OP_MOVE, dst, r[1]);
      } else if (r[0] === 'upval') {
        this.emit(OP_LOAD_UPVAL, dst, r[1]);
      }
    } else if (t === 'index') {
      const tmp = this.scope.reg_counter[0];
      this.scope.reg_counter[0] += 2;
      this._expr(node.obj, tmp);
      this._expr(node.key, tmp + 1);
      this.emit(OP_GET_TABLE, dst, tmp, tmp + 1);
      this.scope.reg_counter[0] = tmp;
    } else if (t === 'field') {
      const tmp = this.scope.reg_counter[0];
      this.scope.reg_counter[0] += 1;
      this._expr(node.obj, tmp);
      this.emit(OP_GET_FIELD, dst, tmp, this.K(node.name));
      this.scope.reg_counter[0] = tmp;
    } else if (t === 'method_call') {
      this._method_call(node, dst);
    } else if (t === 'call') {
      this._call(node, dst, 1);
    } else if (t === 'binop') {
      this._binop(node, dst);
    } else if (t === 'unop') {
      this._unop(node, dst);
    } else if (t === 'table_constructor') {
      this._table_ctor(node, dst);
    } else if (t === 'function') {
      this._function_expr(node, dst);
    } else if (t === 'multi') {
      this._expr(node.exprs[0], dst);
    } else if (t === 'paren') {
      const inner = node.inner;
      if (inner.type === 'call') this._call(inner, dst, 1);
      else if (inner.type === 'method_call') this._method_call(inner, dst);
      else if (inner.type === 'vararg') this.emit(OP_VARARG, dst, 1);
      else this._expr(inner, dst);
    } else {
      throw new SyntaxError(`Unknown expression node type: ${t}`);
    }
  }

  _binop(node, dst) {
    const op = node.op;
    const tmp = this.scope.reg_counter[0];
    this.scope.reg_counter[0] += 2;
    const leftR = tmp;
    const rightR = tmp + 1;
    this._expr(node.left, leftR);

    if (op === 'and') {
      const jf = this.emit(OP_JUMP_FALSE_NK, leftR, 0);
      this._expr(node.right, rightR);
      this.emit(OP_MOVE, dst, rightR);
      const end = this.emit(OP_JUMP, 0);
      this.patch(jf, null, this.pc());
      this.emit(OP_MOVE, dst, leftR);
      this.patch(end, this.pc());
    } else if (op === 'or') {
      const jt = this.emit(OP_JUMP_TRUE_NK, leftR, 0);
      this._expr(node.right, rightR);
      this.emit(OP_MOVE, dst, rightR);
      const end = this.emit(OP_JUMP, 0);
      this.patch(jt, null, this.pc());
      this.emit(OP_MOVE, dst, leftR);
      this.patch(end, this.pc());
    } else {
      this._expr(node.right, rightR);
      const opMap = {
        '+': OP_ADD, '-': OP_SUB, '*': OP_MUL, '/': OP_DIV,
        '//': OP_IDIV, '%': OP_MOD, '^': OP_POW, '..': OP_CONCAT,
        '==': OP_EQ, '~=': OP_NE, '<': OP_LT, '<=': OP_LE, '>': OP_GT, '>=': OP_GE,
        '&': OP_BAND, '|': OP_BOR, '~': OP_BXOR, '<<': OP_SHL, '>>': OP_SHR,
      };
      this.emit(opMap[op], dst, leftR, rightR);
    }

    this.scope.reg_counter[0] = tmp;
  }

  _binop_regs(op, dst, leftR, rightR) {
    const opMap = {
      '+': OP_ADD, '-': OP_SUB, '*': OP_MUL, '/': OP_DIV,
      '//': OP_IDIV, '%': OP_MOD, '^': OP_POW, '..': OP_CONCAT,
      '&': OP_BAND, '|': OP_BOR, '~': OP_BXOR, '<<': OP_SHL, '>>': OP_SHR,
    };
    this.emit(opMap[op], dst, leftR, rightR);
  }

  _unop(node, dst) {
    const tmp = this.scope.reg_counter[0];
    this.scope.reg_counter[0] += 1;
    this._expr(node.operand, tmp);
    const opMap = { '-': OP_UNM, not: OP_NOT, '#': OP_LEN, '~': OP_BNOT };
    this.emit(opMap[node.op], dst, tmp);
    this.scope.reg_counter[0] = tmp;
  }

  _call(node, dst, nresults) {
    const base = this.scope.reg_counter[0];
    this.scope.reg_counter[0] += 1;
    const fnR = base;
    this._expr(node.fn, fnR);

    const args = node.args;
    let argc = args.length;
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      const ar = base + 1 + i;
      this.scope.reg_counter[0] = ar + 1;
      if (i === argc - 1 && (a.type === 'call' || a.type === 'method_call' || a.type === 'vararg')) {
        this._call_multiret(a, ar);
        argc = -1;
      } else {
        this._expr(a, ar);
      }
    }

    this.emit(OP_CALL, fnR, argc >= 0 ? argc : 255, nresults);
    if (dst !== fnR) this.emit(OP_MOVE, dst, fnR);
    this.scope.reg_counter[0] = base;
  }

  _call_multiret(node, baseR) {
    if (node.type === 'call') {
      this.scope.reg_counter[0] = baseR + 1;
      this._expr(node.fn, baseR);
      const args = node.args;
      let argc = args.length;
      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        const ar = baseR + 1 + i;
        this.scope.reg_counter[0] = ar + 1;
        if (i === argc - 1 && (a.type === 'call' || a.type === 'method_call' || a.type === 'vararg')) {
          this._call_multiret(a, ar);
          argc = -1;
        } else {
          this._expr(a, ar);
        }
      }
      this.emit(OP_CALL, baseR, argc >= 0 ? argc : 255, 255);
    } else if (node.type === 'method_call') {
      this._method_call_multiret(node, baseR);
    } else if (node.type === 'vararg') {
      this.emit(OP_VARARG, baseR, 255);
    }
  }

  _method_call(node, dst) {
    const base = this.scope.reg_counter[0];
    this.scope.reg_counter[0] += 1;
    const objR = base;
    this._expr(node.obj, objR);
    const args = node.args;
    let argc = args.length;
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      const ar = base + 1 + i;
      this.scope.reg_counter[0] = ar + 1;
      if (i === argc - 1 && (a.type === 'call' || a.type === 'method_call' || a.type === 'vararg')) {
        this._call_multiret(a, ar);
        argc = -1;
      } else {
        this._expr(a, ar);
      }
    }
    this.emit(OP_CALL_METHOD, objR, this.K(node.method), argc >= 0 ? argc : 255);
    if (dst !== objR) this.emit(OP_MOVE, dst, objR);
    this.scope.reg_counter[0] = base;
  }

  _method_call_multiret(node, baseR) {
    this.scope.reg_counter[0] = baseR + 1;
    this._expr(node.obj, baseR);
    const args = node.args;
    let argc = args.length;
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      const ar = baseR + 1 + i;
      this.scope.reg_counter[0] = ar + 1;
      if (i === argc - 1 && (a.type === 'call' || a.type === 'method_call' || a.type === 'vararg')) {
        this._call_multiret(a, ar);
        argc = -1;
      } else {
        this._expr(a, ar);
      }
    }
    this.emit(OP_CALL_METHOD, baseR, this.K(node.method), (argc >= 0 ? argc : 255) | 0x100);
  }

  _table_ctor(node, dst) {
    this.emit(OP_NEW_TABLE, dst);
    let arrayIdx = 1;
    const fields = node.fields;
    for (let fi = 0; fi < fields.length; fi++) {
      const entry = fields[fi];
      const tmp = this.scope.reg_counter[0];
      this.scope.reg_counter[0] += 2;
      if (entry.type === 'array_field') {
        const valR = tmp;
        const isLast = fi === fields.length - 1;
        const vt = entry.value.type;
        if (isLast && (vt === 'call' || vt === 'method_call' || vt === 'vararg')) {
          this._call_multiret(entry.value, valR);
          this.emit(OP_SET_LIST_MULTI, dst, valR, this.K(arrayIdx));
        } else {
          this._expr(entry.value, valR);
          const ki = this.K(arrayIdx);
          this.emit(OP_SET_LIST, dst, ki, valR);
          arrayIdx += 1;
        }
      } else if (entry.type === 'string_field') {
        const valR = tmp;
        this._expr(entry.value, valR);
        this.emit(OP_SET_FIELD, dst, this.K(entry.key), valR);
      } else if (entry.type === 'expr_field') {
        const keyR = tmp;
        const valR = tmp + 1;
        this._expr(entry.key, keyR);
        this._expr(entry.value, valR);
        this.emit(OP_SET_TABLE, dst, keyR, valR);
      }
      this.scope.reg_counter[0] = tmp;
    }
  }

  _function_expr(node, dst) {
    const child = this.child();
    child.proto.params = node.params.length;
    child.proto.is_vararg = Boolean(node.is_vararg);
    for (const p of node.params) child.scope.alloc(p);
    child._stmts(node.body);
    child._resolve_gotos();
    const ins = child.proto.instructions;
    if (
      ins.length === 0 ||
      (!OP_RETURN.includes(ins[ins.length - 1].op) && !OP_RETURN_NONE.includes(ins[ins.length - 1].op))
    ) {
      child.emit(OP_RETURN_NONE, 0);
    }
    const idx = this.proto.protos.length;
    this.proto.protos.push(child.proto);
    this.emit(OP_CLOSURE, dst, idx);
  }

  _stmts(stmts) {
    for (const s of stmts) this._stmt(s);
  }

  _stmt(node) {
    const t = node.type;
    if (t === 'local') {
      const names = node.names;
      const exprs = node.values || [];
      const regs = [];
      for (let i = 0; i < names.length; i++) {
        const reg = this.scope.reg_counter[0];
        this.scope.reg_counter[0] += 1;
        regs.push(reg);
      }
      const nexprs = exprs.length;
      let stretched = false;
      for (let i = 0; i < exprs.length; i++) {
        const e = exprs[i];
        const reg = i < regs.length ? regs[i] : this.scope.reg_counter[0];
        if (i === nexprs - 1 && (e.type === 'call' || e.type === 'method_call' || e.type === 'vararg')) {
          if (i < names.length - 1) {
            const need = names.length - i;
            const tmp = this.scope.reg_counter[0];
            this.scope.reg_counter[0] = tmp + need;
            this._call_multiret(e, tmp);
            for (let k = 0; k < need; k++) {
              this.emit(OP_MOVE, regs[i + k], tmp + k);
            }
            this.scope.reg_counter[0] = tmp;
            stretched = true;
          } else {
            this._expr(e, reg);
          }
        } else if (i < regs.length) {
          this._expr(e, reg);
        } else {
          const tmp = this.scope.reg_counter[0];
          this.scope.reg_counter[0] = tmp + 1;
          this._expr(e, tmp);
          this.scope.reg_counter[0] = tmp;
        }
      }
      if (!stretched) {
        for (let i = nexprs; i < names.length; i++) {
          this.emit(OP_LOAD_CONST, regs[i], this.K(null));
        }
      }
      for (let i = 0; i < names.length; i++) {
        this.scope.locals.set(names[i], regs[i]);
      }
    } else if (t === 'compound_assign') {
      const tgt = node.target;
      const op = node.op;
      const tt = tgt.type;
      const tmpBase = this.scope.reg_counter[0];

      if (tt === 'var') {
        const r = this.resolve(tgt.name);
        const curR = this.scope.reg_counter[0];
        this.scope.reg_counter[0] += 1;
        if (r === null) this.emit(OP_LOAD_GLOBAL, curR, this.K(tgt.name));
        else if (r[0] === 'local') this.emit(OP_MOVE, curR, r[1]);
        else if (r[0] === 'upval') this.emit(OP_LOAD_UPVAL, curR, r[1]);

        const rhsR = this.scope.reg_counter[0];
        this.scope.reg_counter[0] += 1;
        this._expr(node.value, rhsR);

        const resR = this.scope.reg_counter[0];
        this.scope.reg_counter[0] += 1;
        this._binop_regs(op, resR, curR, rhsR);

        if (r === null) this.emit(OP_SET_GLOBAL, this.K(tgt.name), resR);
        else if (r[0] === 'local') this.emit(OP_MOVE, r[1], resR);
        else if (r[0] === 'upval') this.emit(OP_SET_UPVAL, r[1], resR);
      } else if (tt === 'index') {
        const objR = this.scope.reg_counter[0];
        const keyR = objR + 1;
        this.scope.reg_counter[0] += 2;
        this._expr(tgt.obj, objR);
        this._expr(tgt.key, keyR);

        const curR = this.scope.reg_counter[0];
        this.scope.reg_counter[0] += 1;
        this.emit(OP_GET_TABLE, curR, objR, keyR);

        const rhsR = this.scope.reg_counter[0];
        this.scope.reg_counter[0] += 1;
        this._expr(node.value, rhsR);

        const resR = this.scope.reg_counter[0];
        this.scope.reg_counter[0] += 1;
        this._binop_regs(op, resR, curR, rhsR);

        this.emit(OP_SET_TABLE, objR, keyR, resR);
      } else if (tt === 'field') {
        const objR = this.scope.reg_counter[0];
        this.scope.reg_counter[0] += 1;
        this._expr(tgt.obj, objR);

        const curR = this.scope.reg_counter[0];
        this.scope.reg_counter[0] += 1;
        this.emit(OP_GET_FIELD, curR, objR, this.K(tgt.name));

        const rhsR = this.scope.reg_counter[0];
        this.scope.reg_counter[0] += 1;
        this._expr(node.value, rhsR);

        const resR = this.scope.reg_counter[0];
        this.scope.reg_counter[0] += 1;
        this._binop_regs(op, resR, curR, rhsR);

        this.emit(OP_SET_FIELD, objR, this.K(tgt.name), resR);
      }
      this.scope.reg_counter[0] = tmpBase;
    } else if (t === 'assign') {
      const targets = node.targets;
      const values = node.values;
      const tmpBase = this.scope.reg_counter[0];
      const nvalues = values.length;
      const ntargets = targets.length;
      const tmps = [];
      for (let i = 0; i < values.length; i++) {
        const v = values[i];
        const isMR = v.type === 'call' || v.type === 'method_call' || v.type === 'vararg';
        if (i === nvalues - 1 && isMR && nvalues < ntargets) {
          const need = ntargets - i;
          const tr = this.scope.reg_counter[0];
          this.scope.reg_counter[0] = tr + need;
          this._call_multiret(v, tr);
          for (let k = 0; k < need; k++) tmps.push(tr + k);
        } else {
          const tr = this.scope.reg_counter[0];
          this.scope.reg_counter[0] = tr + 1;
          if (i === nvalues - 1 && isMR) this._call_multiret(v, tr);
          else this._expr(v, tr);
          tmps.push(tr);
        }
      }

      const valBase = this.scope.reg_counter[0];
      for (let i = 0; i < targets.length; i++) {
        const tgt = targets[i];
        const src = i < tmps.length ? tmps[i] : null;
        const valR = valBase + i;
        this.scope.reg_counter[0] = valR + 1;
        if (src !== null) this.emit(OP_MOVE, valR, src);
        else this.emit(OP_LOAD_CONST, valR, this.K(null));

        const tt = tgt.type;
        if (tt === 'var') {
          const r = this.resolve(tgt.name);
          if (r === null) this.emit(OP_SET_GLOBAL, this.K(tgt.name), valR);
          else if (r[0] === 'local') this.emit(OP_MOVE, r[1], valR);
          else if (r[0] === 'upval') this.emit(OP_SET_UPVAL, r[1], valR);
        } else if (tt === 'index') {
          const tr2 = this.scope.reg_counter[0];
          this.scope.reg_counter[0] += 2;
          this._expr(tgt.obj, tr2);
          this._expr(tgt.key, tr2 + 1);
          this.emit(OP_SET_TABLE, tr2, tr2 + 1, valR);
          this.scope.reg_counter[0] = valR + 1;
        } else if (tt === 'field') {
          const tr2 = this.scope.reg_counter[0];
          this.scope.reg_counter[0] += 1;
          this._expr(tgt.obj, tr2);
          this.emit(OP_SET_FIELD, tr2, this.K(tgt.name), valR);
          this.scope.reg_counter[0] = valR + 1;
        }
      }
      this.scope.reg_counter[0] = tmpBase;
    } else if (t === 'call_stmt') {
      this._call(node, this.scope.reg_counter[0], 0);
    } else if (t === 'method_call_stmt') {
      this._method_call(node, this.scope.reg_counter[0]);
    } else if (t === 'return') {
      const exprs = node.values || [];
      if (exprs.length === 0) {
        this.emit(OP_RETURN_NONE, 0);
        return;
      }
      const base = this.scope.reg_counter[0];
      let argc = exprs.length;
      for (let i = 0; i < exprs.length; i++) {
        const e = exprs[i];
        const r = base + i;
        this.scope.reg_counter[0] = r + 1;
        if (i === argc - 1 && (e.type === 'call' || e.type === 'method_call' || e.type === 'vararg')) {
          this._call_multiret(e, r);
          argc = -1;
        } else {
          this._expr(e, r);
        }
      }
      this.emit(OP_RETURN, base, argc >= 0 ? argc : 255);
      this.scope.reg_counter[0] = base;
    } else if (t === 'do') {
      const saved = this.push_scope();
      this._stmts(node.body);
      this.pop_scope(saved);
    } else if (t === 'if') {
      this._if(node);
    } else if (t === 'while') {
      this._while(node);
    } else if (t === 'repeat') {
      this._repeat(node);
    } else if (t === 'numeric_for') {
      this._numeric_for(node);
    } else if (t === 'generic_for') {
      this._generic_for(node);
    } else if (t === 'function_def') {
      const dstInfo = node.target.length === 1 ? this.resolve(node.target[0]) : null;
      const fnNode = {
        type: 'function',
        params: node.params,
        body: node.body,
        is_vararg: Boolean(node.is_vararg),
      };
      if (node.target.length === 1 && dstInfo && dstInfo[0] === 'local') {
        this._function_expr(fnNode, dstInfo[1]);
      } else {
        const tmp = this.scope.reg_counter[0];
        this.scope.reg_counter[0] += 1;
        this._function_expr(fnNode, tmp);
        if (node.target.length === 1) {
          const name = node.target[0];
          const r = this.resolve(name);
          if (r === null) this.emit(OP_SET_GLOBAL, this.K(name), tmp);
          else if (r[0] === 'local') this.emit(OP_MOVE, r[1], tmp);
          else if (r[0] === 'upval') this.emit(OP_SET_UPVAL, r[1], tmp);
        } else if (node.target.length > 1) {
          const objR = this.scope.reg_counter[0];
          this.scope.reg_counter[0] += 1;
          const r = this.resolve(node.target[0]);
          if (r && r[0] === 'local') this.emit(OP_MOVE, objR, r[1]);
          else if (r && r[0] === 'upval') this.emit(OP_LOAD_UPVAL, objR, r[1]);
          else this.emit(OP_LOAD_GLOBAL, objR, this.K(node.target[0]));
          for (const part of node.target.slice(1, -1)) {
            this.emit(OP_GET_FIELD, objR, objR, this.K(part));
          }
          this.emit(OP_SET_FIELD, objR, this.K(node.target[node.target.length - 1]), tmp);
        }
        this.scope.reg_counter[0] = tmp;
      }
    } else if (t === 'local_function') {
      const reg = this.scope.alloc(node.name);
      const fnNode = {
        type: 'function',
        params: node.params,
        body: node.body,
        is_vararg: Boolean(node.is_vararg),
      };
      this._function_expr(fnNode, reg);
    } else if (t === 'break') {
      const j = this.emit(OP_JUMP, 0);
      this.break_patches.push(j);
    } else if (t === 'continue') {
      const j = this.emit(OP_JUMP, 0);
      this.continue_patches.push(j);
    } else if (t === 'label') {
      this.scope.labels.set(node.name, this.pc());
    } else if (t === 'goto') {
      const j = this.emit(OP_JUMP, 0);
      this.scope.gotos.push([j, node.name]);
    } else {
      throw new SyntaxError(`Unknown statement node type: ${t}`);
    }
  }

  _if(node) {
    const endJumps = [];
    const condR = this.scope.reg_counter[0];
    this.scope.reg_counter[0] += 1;
    this._expr(node.cond, condR);
    const jf = this.emit(OP_JUMP_FALSE, condR, 0);
    this.scope.reg_counter[0] = condR;
    let saved = this.push_scope();
    this._stmts(node.body);
    this.pop_scope(saved);
    if ((node.elseif && node.elseif.length > 0) || node.else) {
      const j = this.emit(OP_JUMP, 0);
      endJumps.push(j);
    }
    this.patch(jf, null, this.pc());
    for (const ei of node.elseif || []) {
      const condR2 = this.scope.reg_counter[0];
      this.scope.reg_counter[0] += 1;
      this._expr(ei.cond, condR2);
      const jf2 = this.emit(OP_JUMP_FALSE, condR2, 0);
      this.scope.reg_counter[0] = condR2;
      saved = this.push_scope();
      this._stmts(ei.body);
      this.pop_scope(saved);
      const j2 = this.emit(OP_JUMP, 0);
      endJumps.push(j2);
      this.patch(jf2, null, this.pc());
    }
    if (node.else) {
      saved = this.push_scope();
      this._stmts(node.else);
      this.pop_scope(saved);
    }
    for (const j of endJumps) this.patch(j, this.pc());
  }

  _while(node) {
    const loopStart = this.pc();
    const condR = this.scope.reg_counter[0];
    this.scope.reg_counter[0] += 1;
    this._expr(node.cond, condR);
    const jf = this.emit(OP_JUMP_FALSE, condR, 0);
    this.scope.reg_counter[0] = condR;
    const oldBreaks = this.break_patches;
    const oldContinues = this.continue_patches;
    this.break_patches = [];
    this.continue_patches = [];
    const saved = this.push_scope();
    this._stmts(node.body);
    for (const cp of this.continue_patches) this.patch(cp, this.pc());
    this.emit_close_upvals(saved);
    this.pop_scope(saved);
    this.emit(OP_JUMP, loopStart);
    this.patch(jf, null, this.pc());
    for (const bp of this.break_patches) this.patch(bp, this.pc());
    this.break_patches = oldBreaks;
    this.continue_patches = oldContinues;
  }

  _repeat(node) {
    const loopStart = this.pc();
    const oldBreaks = this.break_patches;
    const oldContinues = this.continue_patches;
    this.break_patches = [];
    this.continue_patches = [];
    const saved = this.push_scope();
    this._stmts(node.body);
    for (const cp of this.continue_patches) this.patch(cp, this.pc());
    const condR = this.scope.reg_counter[0];
    this.scope.reg_counter[0] += 1;
    this._expr(node.cond, condR);
    this.scope.reg_counter[0] = condR;
    this.emit_close_upvals(saved);
    this.emit(OP_JUMP_FALSE, condR, loopStart);
    this.pop_scope(saved);
    for (const bp of this.break_patches) this.patch(bp, this.pc());
    this.break_patches = oldBreaks;
    this.continue_patches = oldContinues;
  }

  _numeric_for(node) {
    const savedReg = this.scope.reg_counter[0];
    const initR = this.scope.reg_counter[0]; this.scope.reg_counter[0] += 1;
    const limitR = this.scope.reg_counter[0]; this.scope.reg_counter[0] += 1;
    const stepR = this.scope.reg_counter[0]; this.scope.reg_counter[0] += 1;
    const varR = this.scope.reg_counter[0]; this.scope.reg_counter[0] += 1;
    this._expr(node.start, initR);
    this._expr(node.limit, limitR);
    if (node.step) this._expr(node.step, stepR);
    else this.emit(OP_LOAD_CONST, stepR, this.K(1));
    const fp = this.emit(OP_FOR_PREP, initR, 0);
    const loopStart = this.pc();
    this.push_scope();
    this.scope.locals.set(node.var, varR);
    const oldBreaks = this.break_patches;
    const oldContinues = this.continue_patches;
    this.break_patches = [];
    this.continue_patches = [];
    this._stmts(node.body);
    const contTarget = this.pc();
    for (const cp of this.continue_patches) this.patch(cp, contTarget);
    this.emit_close_upvals(varR);
    this.pop_scope(savedReg + 4);
    const fl = this.emit(OP_FOR_LOOP, initR, 0);
    this.patch(fp, null, this.pc());
    this.patch(fl, null, loopStart);
    for (const bp of this.break_patches) this.patch(bp, this.pc());
    this.break_patches = oldBreaks;
    this.continue_patches = oldContinues;
    this.scope.reg_counter[0] = savedReg;
  }

  _generic_for(node) {
    const savedReg = this.scope.reg_counter[0];
    const iterR = this.scope.reg_counter[0]; this.scope.reg_counter[0] += 1;
    const stateR = this.scope.reg_counter[0]; this.scope.reg_counter[0] += 1;
    const ctrlR = this.scope.reg_counter[0]; this.scope.reg_counter[0] += 1;
    const exprs = node.iters;
    const lastIdx = exprs.length - 1;
    const slots = [iterR, stateR, ctrlR];
    let i = 0;
    while (i < 3) {
      if (i < exprs.length) {
        const e = exprs[i];
        if (i === lastIdx && (e.type === 'call' || e.type === 'method_call' || e.type === 'vararg')) {
          const tmp = this.scope.reg_counter[0];
          this.scope.reg_counter[0] = tmp + 1;
          this._call_multiret(e, tmp);
          const remaining = 3 - i;
          for (let k = 0; k < remaining; k++) {
            this.emit(OP_MOVE, slots[i + k], tmp + k);
          }
          this.scope.reg_counter[0] = ctrlR + 1;
          break;
        } else {
          this._expr(e, slots[i]);
        }
      } else {
        this.emit(OP_LOAD_CONST, slots[i], this.K(null));
      }
      i += 1;
    }
    const loopStart = this.pc();
    const varRegs = [];
    for (const vn of node.vars) {
      const vr = this.scope.reg_counter[0];
      this.scope.reg_counter[0] += 1;
      varRegs.push(vr);
    }
    this.emit(OP_TFOR_CALL, iterR, 0, node.vars.length);
    const jf = this.emit(OP_TFOR_LOOP, varRegs.length > 0 ? varRegs[0] : ctrlR, 0);
    this.push_scope();
    for (let k = 0; k < node.vars.length; k++) {
      this.scope.locals.set(node.vars[k], varRegs[k]);
    }
    const oldBreaks = this.break_patches;
    const oldContinues = this.continue_patches;
    this.break_patches = [];
    this.continue_patches = [];
    this._stmts(node.body);
    const contTarget = this.pc();
    for (const cp of this.continue_patches) this.patch(cp, contTarget);
    this.emit_close_upvals(varRegs.length > 0 ? varRegs[0] : ctrlR + 1);
    this.pop_scope(savedReg + 3 + node.vars.length);
    this.emit(OP_JUMP, loopStart);
    this.patch(jf, null, this.pc());
    for (const bp of this.break_patches) this.patch(bp, this.pc());
    this.break_patches = oldBreaks;
    this.continue_patches = oldContinues;
    this.scope.reg_counter[0] = savedReg;
  }

  _resolve_gotos() {
    for (const [j, name] of this.scope.gotos) {
      if (this.scope.labels.has(name)) {
        this.patch(j, this.scope.labels.get(name));
      } else {
        throw new SyntaxError(`no visible label '${name}' for <goto>`);
      }
    }
  }

  compile_chunk(stmts, isVararg = true) {
    this.proto.is_vararg = isVararg;
    this._stmts(stmts);
    this._resolve_gotos();
    const ins = this.proto.instructions;
    if (
      ins.length === 0 ||
      (!OP_RETURN.includes(ins[ins.length - 1].op) && !OP_RETURN_NONE.includes(ins[ins.length - 1].op))
    ) {
      this.emit(OP_RETURN_NONE, 0);
    }
  }

  serialize(opmap = null) {
    if (opmap !== null) {
      this.proto._ensure_melodie_trap(opmap);
      for (const p of this.proto.protos) {
        this._ensure_melodie_trap_recursive(p, opmap);
      }
    }
    const allStrings = [];
    this.proto.collect_strings(allStrings);
    const [pool, stringIndexMap] = mltn.buildStringPool(allStrings);
    const poolSeed = mltn.genSeed();
    const poolBlock = mltn.encodeStringPoolBlock(pool, poolSeed);
    const body = this.proto.serialize(stringIndexMap, opmap);
    return Buffer.concat([
      Buffer.from([poolSeed]),
      mltn.writeUvarint(poolBlock.length),
      poolBlock,
      body,
    ]);
  }

  _ensure_melodie_trap_recursive(proto, opmap) {
    proto._ensure_melodie_trap(opmap);
    for (const p of proto.protos) {
      this._ensure_melodie_trap_recursive(p, opmap);
    }
  }

  serialize_mltn_only() {
    const allStrings = [];
    this.proto.collect_strings(allStrings);
    const [pool, stringIndexMap] = mltn.buildStringPool(allStrings);
    const poolSeed = mltn.genSeed();
    const poolBlock = mltn.encodeStringPoolBlock(pool, poolSeed);
    const body = this.proto.serialize_mltn_only(stringIndexMap);
    return Buffer.concat([
      Buffer.from([poolSeed]),
      mltn.writeUvarint(poolBlock.length),
      poolBlock,
      body,
    ]);
  }

  serialize_legacy() {
    return this.proto.serialize_legacy();
  }
}

export const KEYWORDS = new Set([
  'and', 'break', 'continue', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function',
  'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true',
  'until', 'while',
]);

function isDigit(ch) {
  return ch >= '0' && ch <= '9';
}

function isAlpha(ch) {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
}

function isAlnum(ch) {
  return isAlpha(ch) || isDigit(ch);
}

export function tokenize(src, target = 'luau') {
  const isGlua = target === 'glua';
  const tokens = [];
  let i = 0;
  const n = src.length;
  const escMap = {
    n: '\n', t: '\t', r: '\r', '\\': '\\', '"': '"', "'": "'",
    '0': '\0', a: '\x07', b: '\b', f: '\f', v: '\v',
  };

  while (i < n) {
    if (isGlua && src[i] === '/' && i + 1 < n && src[i + 1] === '/') {
      i += 2;
      while (i < n && src[i] !== '\n') i += 1;
      continue;
    }
    if (isGlua && src[i] === '/' && i + 1 < n && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end !== -1 ? end + 2 : n;
      continue;
    }
    if (src[i] === '`') {
      let j = i + 1;
      while (j < n && src[j] !== '`') {
        if (src[j] === '\n' || src[j] === '\r') throw new SyntaxError('unfinished hash literal');
        j += 1;
      }
      if (j >= n) throw new SyntaxError('unterminated hash literal');
      const content = src.slice(i + 1, j);
      tokens.push(['NUMBER', String(joaat(content))]);
      i = j + 1;
      continue;
    }
    if (src[i] === '-' && i + 1 < n && src[i + 1] === '-') {
      if (i + 3 < n && src[i + 2] === '[' && src[i + 3] === '[') {
        i += 4;
        while (i < n && !(src[i] === ']' && i + 1 < n && src[i + 1] === ']')) i += 1;
        i += 2;
      } else {
        while (i < n && src[i] !== '\n') i += 1;
      }
      continue;
    }
    if (src[i] === ' ' || src[i] === '\t' || src[i] === '\r' || src[i] === '\n') {
      i += 1;
      continue;
    }
    if (src[i] === '[' && i + 1 < n && src[i + 1] === '[') {
      i += 2;
      const s = [];
      while (i < n && !(src[i] === ']' && i + 1 < n && src[i + 1] === ']')) {
        s.push(src[i]);
        i += 1;
      }
      i += 2;
      tokens.push(['STRING', s.join('')]);
      continue;
    }
    if (src[i] === '"' || src[i] === "'") {
      const q = src[i];
      i += 1;
      const s = [];
      while (i < n && src[i] !== q) {
        if (src[i] === '\\') {
          i += 1;
          if (i < n) {
            if (isDigit(src[i])) {
              const j = i;
              while (i < n && i - j < 3 && isDigit(src[i])) i += 1;
              s.push(String.fromCharCode(Number.parseInt(src.slice(j, i), 10)));
              continue;
            } else if ((src[i] === 'x' || src[i] === 'X') && i + 2 < n && /^[0-9a-fA-F]{2}$/.test(src.slice(i + 1, i + 3))) {
              s.push(String.fromCharCode(Number.parseInt(src.slice(i + 1, i + 3), 16)));
              i += 3;
              continue;
            } else if (src[i] === 'u' && i + 1 < n && src[i + 1] === '{') {
              const cb = src.indexOf('}', i + 2);
              if (cb !== -1 && cb - (i + 2) <= 8) {
                const hs = src.slice(i + 2, cb);
                if (hs.length > 0 && /^[0-9a-fA-F]+$/.test(hs)) {
                  s.push(String.fromCodePoint(Number.parseInt(hs, 16)));
                  i = cb + 1;
                  continue;
                }
              }
            } else if (src[i] === 'z') {
              i += 1;
              while (i < n && ' \t\r\n'.includes(src[i])) i += 1;
              continue;
            } else if (src[i] === '\r' || src[i] === '\n') {
              if (src[i] === '\r' && i + 1 < n && src[i + 1] === '\n') i += 1;
              s.push('\n');
              i += 1;
              continue;
            }
            s.push(escMap[src[i]] ?? src[i]);
            i += 1;
          }
        } else {
          s.push(src[i]);
          i += 1;
        }
      }
      i += 1;
      tokens.push(['STRING', s.join('')]);
      continue;
    }
    if (isDigit(src[i]) || (src[i] === '.' && i + 1 < n && isDigit(src[i + 1]))) {
      const j = i;
      const twoPrefix = src.slice(i, i + 2);
      if (twoPrefix === '0x' || twoPrefix === '0X') {
        i += 2;
        while (i < n && '0123456789abcdefABCDEF_.pP'.includes(src[i])) {
          if ((src[i] === 'p' || src[i] === 'P') && i + 1 < n && (src[i + 1] === '+' || src[i + 1] === '-')) {
            i += 2;
          } else {
            i += 1;
          }
        }
        tokens.push(['NUMBER', src.slice(j, i)]);
      } else if (twoPrefix === '0b' || twoPrefix === '0B') {
        i += 2;
        while (i < n && (src[i] === '0' || src[i] === '1' || src[i] === '_')) i += 1;
        tokens.push(['NUMBER', src.slice(j, i)]);
      } else {
        while (i < n && (isDigit(src[i]) || '._eE'.includes(src[i]))) {
          if ((src[i] === 'e' || src[i] === 'E') && i + 1 < n && (src[i + 1] === '+' || src[i + 1] === '-')) {
            i += 2;
          } else {
            i += 1;
          }
        }
        tokens.push(['NUMBER', src.slice(j, i)]);
      }
      continue;
    }
    if (isAlpha(src[i]) || src[i] === '_') {
      const j = i;
      while (i < n && (isAlnum(src[i]) || src[i] === '_')) i += 1;
      const word = src.slice(j, i);
      tokens.push([KEYWORDS.has(word) ? 'KW' : 'NAME', word]);
      continue;
    }
    const three = src.slice(i, i + 3);
    if (three === '...' || three === '//=' || three === '..=' || three === '<<=' || three === '>>=') {
      tokens.push(['OP', three]);
      i += 3;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (isGlua && two === '!=') {
      tokens.push(['OP', '~=']);
      i += 2;
      continue;
    }
    if (isGlua && two === '&&') {
      tokens.push(['KW', 'and']);
      i += 2;
      continue;
    }
    if (isGlua && two === '||') {
      tokens.push(['KW', 'or']);
      i += 2;
      continue;
    }
    if ([
      '==', '~=', '<=', '>=', '..', '//', '<<', '>>',
      '+=', '-=', '*=', '/=', '%=', '^=', '&=', '|=',
    ].includes(two)) {
      tokens.push(['OP', two]);
      i += 2;
      continue;
    }
    if (isGlua && src[i] === '!') {
      tokens.push(['KW', 'not']);
      i += 1;
      continue;
    }
    if ('+-*/%^<>=.&|~'.includes(src[i])) {
      tokens.push(['OP', src[i]]);
      i += 1;
      continue;
    }
    if (src[i] === '(') { tokens.push(['LPAREN', '(']); i += 1; continue; }
    if (src[i] === ')') { tokens.push(['RPAREN', ')']); i += 1; continue; }
    if (src[i] === '[') { tokens.push(['LBRACK', '[']); i += 1; continue; }
    if (src[i] === ']') { tokens.push(['RBRACK', ']']); i += 1; continue; }
    if (src[i] === '{') { tokens.push(['LBRACE', '{']); i += 1; continue; }
    if (src[i] === '}') { tokens.push(['RBRACE', '}']); i += 1; continue; }
    if (src[i] === ',') { tokens.push(['COMMA', ',']); i += 1; continue; }
    if (src[i] === ';') { tokens.push(['SEMI', ';']); i += 1; continue; }
    if (src[i] === ':') {
      if (i + 1 < n && src[i + 1] === ':') {
        tokens.push(['OP', '::']);
        i += 2;
      } else {
        tokens.push(['COLON', ':']);
        i += 1;
      }
      continue;
    }
    if (src[i] === '#') { tokens.push(['OP', '#']); i += 1; continue; }
    i += 1;
  }
  tokens.push(['EOF', '']);
  return tokens;
}

function parseHexFloat(clean) {
  const m = /^([+-]?)0[xX]([0-9a-fA-F]*)(?:\.([0-9a-fA-F]*))?(?:[pP]([+-]?\d+))?$/.exec(clean);
  if (!m) return Number(clean);
  const sign = m[1] === '-' ? -1 : 1;
  const intPart = m[2] || '0';
  const fracPart = m[3] || '';
  const expPart = m[4] ? Number.parseInt(m[4], 10) : 0;
  let val = Number.parseInt(intPart, 16);
  if (fracPart.length > 0) {
    val += Number.parseInt(fracPart, 16) / Math.pow(16, fracPart.length);
  }
  return sign * val * Math.pow(2, expPart);
}

const COMPOUND_OPS = {
  '+=': '+', '-=': '-', '*=': '*', '/=': '/',
  '//=': '//', '%=': '%', '^=': '^', '..=': '..',
  '&=': '&', '|=': '|', '<<=': '<<', '>>=': '>>',
};

export class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
  }

  peek(offset = 0) {
    const p = this.pos + offset;
    if (p < this.tokens.length) return this.tokens[p];
    return ['EOF', ''];
  }

  consume(kind = null, val = null) {
    const tok = this.tokens[this.pos];
    if (kind && tok[0] !== kind) {
      throw new SyntaxError(`Expected ${kind} got ${tok[0]}:${tok[1]} at pos ${this.pos}`);
    }
    if (val && tok[1] !== val) {
      throw new SyntaxError(`Expected '${val}' got ${tok[0]}:${tok[1]} at pos ${this.pos}`);
    }
    this.pos += 1;
    return tok;
  }

  match(kind, val = null) {
    const tok = this.peek();
    if (tok[0] === kind && (val === null || tok[1] === val)) {
      this.pos += 1;
      return tok;
    }
    return null;
  }

  check(kind, val = null) {
    const tok = this.peek();
    return tok[0] === kind && (val === null || tok[1] === val);
  }

  parse() {
    const stmts = this.parse_block();
    this.consume('EOF');
    return stmts;
  }

  parse_block() {
    const stmts = [];
    while (true) {
      const tok = this.peek();
      if (tok[0] === 'EOF') break;
      if (tok[0] === 'KW' && (tok[1] === 'end' || tok[1] === 'else' || tok[1] === 'elseif' || tok[1] === 'until')) {
        break;
      }
      const s = this.parse_stmt();
      if (s) stmts.push(s);
    }
    return stmts;
  }

  parse_stmt() {
    const tok = this.peek();
    if (tok[0] === 'SEMI') {
      this.consume();
      return null;
    }
    if (tok[0] === 'OP' && tok[1] === '::') {
      this.consume('OP', '::');
      const name = this.consume('NAME')[1];
      this.consume('OP', '::');
      return { type: 'label', name };
    }
    if (tok[0] === 'KW') {
      const kw = tok[1];
      if (kw === 'goto') {
        this.consume('KW', 'goto');
        const name = this.consume('NAME')[1];
        return { type: 'goto', name };
      }
      if (kw === 'local') return this.parse_local();
      if (kw === 'return') return this.parse_return();
      if (kw === 'if') return this.parse_if();
      if (kw === 'while') return this.parse_while();
      if (kw === 'repeat') return this.parse_repeat();
      if (kw === 'for') return this.parse_for();
      if (kw === 'do') return this.parse_do();
      if (kw === 'function') return this.parse_function_stmt();
      if (kw === 'break') { this.consume(); return { type: 'break' }; }
      if (kw === 'continue') { this.consume(); return { type: 'continue' }; }
    }
    return this.parse_expr_stmt();
  }

  parse_local() {
    this.consume('KW', 'local');
    if (this.check('KW', 'function')) {
      this.consume('KW', 'function');
      const name = this.consume('NAME')[1];
      const [params, isVararg] = this.parse_params();
      const body = this.parse_block();
      this.consume('KW', 'end');
      return { type: 'local_function', name, params, body, is_vararg: isVararg };
    }
    const parseLocalName = () => {
      const n = this.consume('NAME')[1];
      if (this.match('OP', '<')) {
        this.consume('NAME');
        this.consume('OP', '>');
      }
      return n;
    };
    const names = [parseLocalName()];
    while (this.match('COMMA')) names.push(parseLocalName());
    let values = [];
    if (this.match('OP', '=')) values = this.parse_expr_list();
    return { type: 'local', names, values };
  }

  parse_return() {
    this.consume('KW', 'return');
    let values = [];
    const tok = this.peek();
    if (!(tok[0] === 'EOF' || (tok[0] === 'KW' && ['end', 'else', 'elseif', 'until'].includes(tok[1])) || tok[0] === 'SEMI')) {
      values = this.parse_expr_list();
    }
    this.match('SEMI');
    return { type: 'return', values };
  }

  parse_if() {
    this.consume('KW', 'if');
    const cond = this.parse_expr();
    this.consume('KW', 'then');
    const body = this.parse_block();
    const elseifs = [];
    let elseBody = null;
    while (this.check('KW', 'elseif')) {
      this.consume();
      const ec = this.parse_expr();
      this.consume('KW', 'then');
      const eb = this.parse_block();
      elseifs.push({ cond: ec, body: eb });
    }
    if (this.match('KW', 'else')) elseBody = this.parse_block();
    this.consume('KW', 'end');
    return { type: 'if', cond, body, elseif: elseifs, else: elseBody };
  }

  parse_while() {
    this.consume('KW', 'while');
    const cond = this.parse_expr();
    this.consume('KW', 'do');
    const body = this.parse_block();
    this.consume('KW', 'end');
    return { type: 'while', cond, body };
  }

  parse_repeat() {
    this.consume('KW', 'repeat');
    const body = this.parse_block();
    this.consume('KW', 'until');
    const cond = this.parse_expr();
    return { type: 'repeat', body, cond };
  }

  parse_for() {
    this.consume('KW', 'for');
    const name = this.consume('NAME')[1];
    if (this.match('OP', '=')) {
      const start = this.parse_expr();
      this.consume('COMMA');
      const limit = this.parse_expr();
      let step = null;
      if (this.match('COMMA')) step = this.parse_expr();
      this.consume('KW', 'do');
      const body = this.parse_block();
      this.consume('KW', 'end');
      return { type: 'numeric_for', var: name, start, limit, step, body };
    }
    const vars = [name];
    while (this.match('COMMA')) vars.push(this.consume('NAME')[1]);
    this.consume('KW', 'in');
    const iters = this.parse_expr_list();
    this.consume('KW', 'do');
    const body = this.parse_block();
    this.consume('KW', 'end');
    return { type: 'generic_for', vars, iters, body };
  }

  parse_do() {
    this.consume('KW', 'do');
    const body = this.parse_block();
    this.consume('KW', 'end');
    return { type: 'do', body };
  }

  parse_function_stmt() {
    this.consume('KW', 'function');
    const target = [this.consume('NAME')[1]];
    let isMethod = false;
    while (this.check('OP', '.')) {
      this.consume();
      target.push(this.consume('NAME')[1]);
    }
    if (this.check('COLON', ':')) {
      this.consume();
      target.push(this.consume('NAME')[1]);
      isMethod = true;
    }
    let [params, isVararg] = this.parse_params();
    if (isMethod) params = ['self', ...params];
    const body = this.parse_block();
    this.consume('KW', 'end');
    return { type: 'function_def', target, params, body, is_vararg: isVararg };
  }

  parse_params() {
    this.consume('LPAREN');
    const params = [];
    let isVararg = false;
    if (!this.check('RPAREN')) {
      while (true) {
        if (this.check('OP', '...')) {
          this.consume();
          isVararg = true;
          break;
        }
        params.push(this.consume('NAME')[1]);
        if (!this.match('COMMA')) break;
      }
    }
    this.consume('RPAREN');
    return [params, isVararg];
  }

  parse_expr_stmt() {
    const expr = this.parse_suffixed_expr();
    const tok = this.peek();
    if (tok[0] === 'OP' && COMPOUND_OPS[tok[1]]) {
      this.consume();
      const baseOp = COMPOUND_OPS[tok[1]];
      const value = this.parse_expr();
      return { type: 'compound_assign', target: expr, op: baseOp, value };
    }
    if (this.check('OP', '=') || this.check('COMMA')) {
      const targets = [expr];
      while (this.match('COMMA')) targets.push(this.parse_suffixed_expr());
      this.consume('OP', '=');
      const values = this.parse_expr_list();
      return { type: 'assign', targets, values };
    }
    if (expr.type === 'call') return { type: 'call_stmt', fn: expr.fn, args: expr.args };
    if (expr.type === 'method_call') {
      return { type: 'method_call_stmt', obj: expr.obj, method: expr.method, args: expr.args };
    }
    throw new SyntaxError(`Unexpected expression statement: ${expr.type}`);
  }

  parse_expr_list() {
    const exprs = [this.parse_expr()];
    while (this.match('COMMA')) exprs.push(this.parse_expr());
    return exprs;
  }

  parse_expr() {
    return this.parse_or();
  }

  parse_or() {
    let left = this.parse_and();
    while (this.check('KW', 'or')) {
      this.consume();
      const right = this.parse_and();
      left = { type: 'binop', op: 'or', left, right };
    }
    return left;
  }

  parse_and() {
    let left = this.parse_compare();
    while (this.check('KW', 'and')) {
      this.consume();
      const right = this.parse_compare();
      left = { type: 'binop', op: 'and', left, right };
    }
    return left;
  }

  parse_compare() {
    let left = this.parse_bor();
    const cmpOps = new Set(['<', '<=', '>', '>=', '==', '~=']);
    while (this.check('OP') && cmpOps.has(this.peek()[1])) {
      const op = this.consume()[1];
      const right = this.parse_bor();
      left = { type: 'binop', op, left, right };
    }
    return left;
  }

  parse_bor() {
    let left = this.parse_bxor();
    while (this.check('OP', '|')) {
      this.consume();
      const right = this.parse_bxor();
      left = { type: 'binop', op: '|', left, right };
    }
    return left;
  }

  parse_bxor() {
    let left = this.parse_band();
    while (this.check('OP', '~')) {
      this.consume();
      const right = this.parse_band();
      left = { type: 'binop', op: '~', left, right };
    }
    return left;
  }

  parse_band() {
    let left = this.parse_shift();
    while (this.check('OP', '&')) {
      this.consume();
      const right = this.parse_shift();
      left = { type: 'binop', op: '&', left, right };
    }
    return left;
  }

  parse_shift() {
    let left = this.parse_concat();
    while (this.check('OP') && (this.peek()[1] === '<<' || this.peek()[1] === '>>')) {
      const op = this.consume()[1];
      const right = this.parse_concat();
      left = { type: 'binop', op, left, right };
    }
    return left;
  }

  parse_concat() {
    const left = this.parse_add();
    if (this.check('OP', '..')) {
      this.consume();
      const right = this.parse_concat();
      return { type: 'binop', op: '..', left, right };
    }
    return left;
  }

  parse_add() {
    let left = this.parse_mul();
    while (this.check('OP') && (this.peek()[1] === '+' || this.peek()[1] === '-')) {
      const op = this.consume()[1];
      const right = this.parse_mul();
      left = { type: 'binop', op, left, right };
    }
    return left;
  }

  parse_mul() {
    let left = this.parse_unary();
    const mulOps = new Set(['*', '/', '%', '//']);
    while (this.check('OP') && mulOps.has(this.peek()[1])) {
      const op = this.consume()[1];
      const right = this.parse_unary();
      left = { type: 'binop', op, left, right };
    }
    return left;
  }

  parse_unary() {
    if (this.check('KW', 'not')) {
      this.consume();
      return { type: 'unop', op: 'not', operand: this.parse_unary() };
    }
    if (this.check('OP', '-')) {
      this.consume();
      return { type: 'unop', op: '-', operand: this.parse_unary() };
    }
    if (this.check('OP', '#')) {
      this.consume();
      return { type: 'unop', op: '#', operand: this.parse_unary() };
    }
    if (this.check('OP', '~')) {
      this.consume();
      return { type: 'unop', op: '~', operand: this.parse_unary() };
    }
    return this.parse_power();
  }

  parse_power() {
    const base = this.parse_suffixed_expr();
    if (this.check('OP', '^')) {
      this.consume();
      const exp = this.parse_unary();
      return { type: 'binop', op: '^', left: base, right: exp };
    }
    return base;
  }

  parse_suffixed_expr() {
    let expr = this.parse_primary();
    while (true) {
      if (this.check('OP', '.')) {
        this.consume();
        const name = this.consume('NAME')[1];
        expr = { type: 'field', obj: expr, name };
      } else if (this.check('LBRACK')) {
        this.consume();
        const key = this.parse_expr();
        this.consume('RBRACK');
        expr = { type: 'index', obj: expr, key };
      } else if (this.check('COLON')) {
        this.consume();
        const method = this.consume('NAME')[1];
        const args = this.parse_call_args();
        expr = { type: 'method_call', obj: expr, method, args };
      } else if (this.check('LPAREN') || this.check('LBRACE') || this.check('STRING')) {
        const args = this.parse_call_args();
        expr = { type: 'call', fn: expr, args };
      } else {
        break;
      }
    }
    return expr;
  }

  parse_call_args() {
    if (this.check('LPAREN')) {
      this.consume('LPAREN');
      let args = [];
      if (!this.check('RPAREN')) args = this.parse_expr_list();
      this.consume('RPAREN');
      return args;
    }
    if (this.check('LBRACE')) return [this.parse_table_ctor()];
    if (this.check('STRING')) {
      const tok = this.consume('STRING');
      return [{ type: 'string', value: tok[1] }];
    }
    throw new SyntaxError(`Expected call args at ${this.peek()[0]}:${this.peek()[1]}`);
  }

  parse_primary() {
    const tok = this.peek();
    if (tok[0] === 'NUMBER') {
      this.consume();
      const clean = tok[1].replace(/_/g, '');
      if (clean.startsWith('0x') || clean.startsWith('0X')) {
        if (clean.includes('.') || clean.toLowerCase().includes('p')) {
          return { type: 'number', value: parseHexFloat(clean) };
        }
        return { type: 'number', value: Number.parseInt(clean.slice(2), 16) };
      }
      if (clean.startsWith('0b') || clean.startsWith('0B')) {
        return { type: 'number', value: Number.parseInt(clean.slice(2), 2) };
      }
      const val = (clean.includes('.') || clean.toLowerCase().includes('e'))
        ? Number.parseFloat(clean)
        : Number.parseInt(clean, 10);
      return { type: 'number', value: val };
    }
    if (tok[0] === 'STRING') {
      this.consume();
      return { type: 'string', value: tok[1] };
    }
    if (tok[0] === 'KW' && tok[1] === 'true') { this.consume(); return { type: 'bool', value: true }; }
    if (tok[0] === 'KW' && tok[1] === 'false') { this.consume(); return { type: 'bool', value: false }; }
    if (tok[0] === 'KW' && tok[1] === 'nil') { this.consume(); return { type: 'nil' }; }
    if (tok[0] === 'OP' && tok[1] === '...') { this.consume(); return { type: 'vararg' }; }
    if (tok[0] === 'NAME') { this.consume(); return { type: 'var', name: tok[1] }; }
    if (tok[0] === 'LPAREN') {
      this.consume();
      const expr = this.parse_expr();
      this.consume('RPAREN');
      if (expr.type === 'call' || expr.type === 'method_call' || expr.type === 'vararg') {
        return { type: 'paren', inner: expr };
      }
      return expr;
    }
    if (tok[0] === 'LBRACE') return this.parse_table_ctor();
    if (tok[0] === 'KW' && tok[1] === 'function') {
      this.consume();
      const [params, isVararg] = this.parse_params();
      const body = this.parse_block();
      this.consume('KW', 'end');
      return { type: 'function', params, body, is_vararg: isVararg };
    }
    throw new SyntaxError(`Unexpected token ${tok[0]}:${tok[1]} at pos ${this.pos}`);
  }

  parse_table_ctor() {
    this.consume('LBRACE');
    const fields = [];
    while (!this.check('RBRACE')) {
      if (this.check('LBRACK')) {
        this.consume();
        const key = this.parse_expr();
        this.consume('RBRACK');
        this.consume('OP', '=');
        const val = this.parse_expr();
        fields.push({ type: 'expr_field', key, value: val });
      } else if (this.peek()[0] === 'NAME' && this.peek(1)[0] === 'OP' && this.peek(1)[1] === '=') {
        const key = this.consume('NAME')[1];
        this.consume('OP', '=');
        const val = this.parse_expr();
        fields.push({ type: 'string_field', key, value: val });
      } else {
        const val = this.parse_expr();
        fields.push({ type: 'array_field', value: val });
      }
      if (!this.match('COMMA') && !this.match('SEMI')) break;
    }
    this.consume('RBRACE');
    return { type: 'table_constructor', fields };
  }
}

export class VMCompileError extends Error {
  constructor(message) {
    super(message);
    this.name = 'VMCompileError';
  }
}

export function _patchGlobalOps(opmap) {
  OP_LOAD_CONST = opmap.LOAD_CONST;
  OP_LOAD_VAR = opmap.LOAD_VAR;
  OP_SET_VAR = opmap.SET_VAR;
  OP_LOAD_GLOBAL = opmap.LOAD_GLOBAL;
  OP_SET_GLOBAL = opmap.SET_GLOBAL;
  OP_LOAD_UPVAL = opmap.LOAD_UPVAL;
  OP_SET_UPVAL = opmap.SET_UPVAL;
  OP_GET_TABLE = opmap.GET_TABLE;
  OP_SET_TABLE = opmap.SET_TABLE;
  OP_NEW_TABLE = opmap.NEW_TABLE;
  OP_SET_LIST = opmap.SET_LIST;
  OP_SET_LIST_MULTI = opmap.SET_LIST_MULTI;
  OP_GET_FIELD = opmap.GET_FIELD;
  OP_SET_FIELD = opmap.SET_FIELD;
  OP_ADD = opmap.ADD;
  OP_SUB = opmap.SUB;
  OP_MUL = opmap.MUL;
  OP_DIV = opmap.DIV;
  OP_MOD = opmap.MOD;
  OP_POW = opmap.POW;
  OP_CONCAT = opmap.CONCAT;
  OP_UNM = opmap.UNM;
  OP_LEN = opmap.LEN;
  OP_NOT = opmap.NOT;
  OP_AND = opmap.AND;
  OP_OR = opmap.OR;
  OP_IDIV = opmap.IDIV;
  OP_BAND = opmap.BAND;
  OP_BOR = opmap.BOR;
  OP_BXOR = opmap.BXOR;
  OP_BNOT = opmap.BNOT;
  OP_SHL = opmap.SHL;
  OP_SHR = opmap.SHR;
  OP_EQ = opmap.EQ;
  OP_NE = opmap.NE;
  OP_LT = opmap.LT;
  OP_LE = opmap.LE;
  OP_GT = opmap.GT;
  OP_GE = opmap.GE;
  OP_JUMP = opmap.JUMP;
  OP_JUMP_FALSE = opmap.JUMP_FALSE;
  OP_JUMP_TRUE = opmap.JUMP_TRUE;
  OP_JUMP_FALSE_NK = opmap.JUMP_FALSE_NK;
  OP_JUMP_TRUE_NK = opmap.JUMP_TRUE_NK;
  OP_JUMP_REG = opmap.JUMP_REG;
  OP_CALL = opmap.CALL;
  OP_CALL_METHOD = opmap.CALL_METHOD;
  OP_RETURN = opmap.RETURN;
  OP_RETURN_NONE = opmap.RETURN_NONE;
  OP_VARARG = opmap.VARARG;
  OP_CLOSURE = opmap.CLOSURE;
  OP_CLOSE_UPVAL = opmap.CLOSE_UPVAL;
  OP_FOR_PREP = opmap.FOR_PREP;
  OP_FOR_LOOP = opmap.FOR_LOOP;
  OP_TFOR_CALL = opmap.TFOR_CALL;
  OP_TFOR_LOOP = opmap.TFOR_LOOP;
  OP_POP = opmap.POP;
  OP_DUP = opmap.DUP;
  OP_MOVE = opmap.MOVE;

  const allValues = flattenOpValues(opmap);
  const [marker, dictMarker] = mltn.pickTwoMarkers(allValues);
  REPEAT_MARKER = marker;
  DICT_MARKER = dictMarker;
  FIELD_DICT_MARKER = mld.pickFieldDictMarker([...allValues, marker, dictMarker]);
}

export function tryCompileVm(source, rng = null, debug = false, target = 'luau', cffMode = 'full') {
  try {
    const opmap = makeOpmap();
    _patchGlobalOps(opmap);
    const tokens = tokenize(source, target);
    const parser = new Parser(tokens);
    const ast = parser.parse();
    const compiler = new Compiler();
    compiler.compile_chunk(ast);
    if (rng !== null && cffMode !== 'none') {
      if (cffMode === 'legacy') {
        flattenBytecode(compiler.proto, rng, opmap);
      } else {
        flattenBytecodeFull(compiler.proto, rng, opmap, target);
      }
    }
    const bytecodeMltn = compiler.serialize(opmap);
    return [bytecodeMltn, opmap, 'mltn'];
  } catch (e) {
    if (debug) {
      console.error(e);
    }
    return null;
  }
}
