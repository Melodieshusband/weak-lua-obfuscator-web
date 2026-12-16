import { Instruction } from './vm.js';
import { buildRevOpmap, flattenOpValues } from './vm_opcodes.js';

export const MELODIE_DECOY = "Melodie doesn't approve of skidding be a good boy";

function _buildMelodieTrap(proto, opmap, regBase = 0) {
  const printConst = proto.add_const('print');
  const decoyConst = proto.add_const(MELODIE_DECOY);
  const rFn = regBase;
  const rArg = regBase + 1;
  const ins = [
    new Instruction(opmap.LOAD_GLOBAL, rFn, printConst),
    new Instruction(opmap.LOAD_CONST, rArg, decoyConst),
    new Instruction(opmap.CALL, rFn, 1, 0),
  ];
  const jumpIdx = ins.length;
  ins.push(new Instruction(opmap.JUMP, 0));
  return [ins, jumpIdx];
}

export const JUMP_A_OPS = new Set(['JUMP']);
export const JUMP_B_OPS = new Set([
  'JUMP_FALSE', 'JUMP_TRUE', 'JUMP_FALSE_NK', 'JUMP_TRUE_NK',
  'FOR_PREP', 'FOR_LOOP', 'TFOR_LOOP',
]);
export const TERMINATOR_OPS = new Set(['JUMP', 'RETURN', 'RETURN_NONE']);

export const ARITY_AB2 = new Set([
  'LOAD_CONST', 'LOAD_VAR', 'SET_VAR', 'LOAD_GLOBAL', 'SET_GLOBAL', 'CLOSURE',
  'LOAD_UPVAL', 'SET_UPVAL',
  'RETURN', 'VARARG',
  'JUMP_FALSE', 'JUMP_TRUE', 'JUMP_FALSE_NK', 'JUMP_TRUE_NK',
  'UNM', 'LEN', 'NOT', 'BNOT',
  'FOR_PREP', 'FOR_LOOP', 'TFOR_LOOP',
  'DUP', 'MOVE',
]);
export const ARITY_AB2C = new Set([
  'GET_TABLE', 'SET_TABLE', 'SET_LIST',
  'SET_LIST_MULTI',
  'GET_FIELD', 'SET_FIELD',
  'ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'POW', 'CONCAT', 'IDIV', 'AND', 'OR',
  'BAND', 'BOR', 'BXOR', 'SHL', 'SHR',
  'EQ', 'NE', 'LT', 'LE', 'GT', 'GE',
  'CALL', 'CALL_METHOD',
  'TFOR_CALL',
]);
export const ARITY_A2 = new Set(['NEW_TABLE', 'RETURN_NONE', 'POP', 'JUMP', 'CLOSE_UPVAL']);

export const JUNK_SAFE_NAMES = new Set([
  'MOVE', 'DUP', 'UNM', 'LEN', 'NOT', 'BNOT',
  'ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'POW', 'CONCAT', 'IDIV',
  'AND', 'OR', 'BAND', 'BOR', 'BXOR', 'SHL', 'SHR',
  'EQ', 'NE', 'LT', 'LE', 'GT', 'GE',
  'NEW_TABLE',
]);

function _isJumpA(name) {
  return JUMP_A_OPS.has(name);
}

function _isJumpB(name) {
  return JUMP_B_OPS.has(name);
}

function _makeJunkInstruction(rng, opmap, junkNames) {
  const name = rng.choice(junkNames);
  const op = opmap[name];
  const reg = () => rng.randint(0, 15);
  if (ARITY_AB2.has(name)) return new Instruction(op, reg(), reg());
  if (ARITY_AB2C.has(name)) return new Instruction(op, reg(), reg(), reg());
  return new Instruction(op, reg());
}

function _splitBlocks(instructions, revOpmap) {
  const n = instructions.length;
  const leadersSet = new Set([0]);
  for (let i = 0; i < n; i++) {
    const ins = instructions[i];
    const name = revOpmap[ins.op];
    if (_isJumpA(name)) {
      leadersSet.add(ins.a);
      if (i + 1 < n) leadersSet.add(i + 1);
    } else if (_isJumpB(name)) {
      leadersSet.add(ins.b);
      if (i + 1 < n) leadersSet.add(i + 1);
    } else if (name === 'RETURN' || name === 'RETURN_NONE') {
      if (i + 1 < n) leadersSet.add(i + 1);
    }
  }
  const leaders = Array.from(leadersSet).filter((x) => x >= 0 && x <= n).sort((a, b) => a - b);
  const blocks = [];
  for (let idx = 0; idx < leaders.length; idx++) {
    const start = leaders[idx];
    const end = idx + 1 < leaders.length ? leaders[idx + 1] : n;
    if (end > start) blocks.push([start, end]);
  }
  return blocks;
}

function _fallsThrough(instructions, end, revOpmap, n) {
  if (end >= n || end === 0) return false;
  const last = instructions[end - 1];
  return !TERMINATOR_OPS.has(revOpmap[last.op]);
}

export function flattenBytecode(proto, rng, opmap) {
  const revOpmap = buildRevOpmap(opmap);
  _flattenProto(proto, rng, revOpmap, opmap);
}

function _flattenProto(proto, rng, revOpmap, opmap) {
  for (const child of proto.protos) {
    _flattenProto(child, rng, revOpmap, opmap);
  }

  const instructions = proto.instructions;
  const n = instructions.length;
  if (n < 4) return;

  const blocks = _splitBlocks(instructions, revOpmap);
  if (blocks.length < 3) return;

  const oldToBlock = new Map();
  for (let bi = 0; bi < blocks.length; bi++) {
    const [s, e] = blocks[bi];
    for (let i = s; i < e; i++) oldToBlock.set(i, bi);
  }

  const fallthroughTarget = new Map();
  for (let bi = 0; bi < blocks.length; bi++) {
    const [, e] = blocks[bi];
    if (_fallsThrough(instructions, e, revOpmap, n)) {
      const nb = oldToBlock.get(e);
      if (nb !== undefined) fallthroughTarget.set(bi, nb);
    }
  }

  const entryBlock = oldToBlock.get(0) ?? 0;
  let order = [];
  for (let bi = 0; bi < blocks.length; bi++) {
    if (bi !== entryBlock) order.push(bi);
  }
  rng.shuffle(order);
  order = [entryBlock, ...order];

  const posOfBlock = new Map();
  for (let pos = 0; pos < order.length; pos++) posOfBlock.set(order[pos], pos);

  const nReal = blocks.length;
  const nJunk = Math.min(Math.max(2, Math.floor(nReal / 2)), nReal);
  let junkNames = Array.from(JUNK_SAFE_NAMES).filter((name) => name in opmap);
  if (junkNames.length === 0) {
    const setNames = new Set(flattenOpValues(opmap).map((v) => revOpmap[v]));
    junkNames = Array.from(setNames);
  }

  const slots = [];
  for (let i = 1; i <= nReal; i++) slots.push(i);
  rng.shuffle(slots);
  const junkAfterSlot = new Set(slots.slice(0, nJunk));
  const junkLengths = new Map();
  for (const slot of junkAfterSlot) junkLengths.set(slot, rng.randint(1, 3));

  let melodieSlot = null;
  const hasPrint = 'LOAD_GLOBAL' in opmap && 'CALL' in opmap && junkAfterSlot.size > 0;
  if (hasPrint) {
    melodieSlot = rng.choice(Array.from(junkAfterSlot));
    junkLengths.set(melodieSlot, 4);
  }

  const needsFallthroughJump = new Map();
  for (let bi = 0; bi < nReal; bi++) {
    if (!fallthroughTarget.has(bi)) continue;
    const pos = posOfBlock.get(bi);
    const nextPos = pos + 1;
    const targetBi = fallthroughTarget.get(bi);
    const isImmediatelyNext = (
      nextPos < nReal &&
      order[nextPos] === targetBi &&
      !junkAfterSlot.has(nextPos)
    );
    if (!isImmediatelyNext) needsFallthroughJump.set(bi, targetBi);
  }

  const newStartOfBlock = new Map();
  let pc = 0;
  const layout = [];
  for (let pos = 0; pos <= nReal; pos++) {
    if (junkAfterSlot.has(pos)) {
      const isMelodie = hasPrint && pos === melodieSlot;
      layout.push(['junk', junkLengths.get(pos), pc, isMelodie]);
      pc += junkLengths.get(pos);
    }
    if (pos < nReal) {
      const bi = order[pos];
      const [s, e] = blocks[bi];
      const length = e - s;
      newStartOfBlock.set(bi, pc);
      layout.push(['real', bi, s, e, pc]);
      pc += length;
      if (needsFallthroughJump.has(bi)) {
        layout.push(['fixjump', bi, pc]);
        pc += 1;
      }
    }
  }

  function remap(oldIndex) {
    const bi = oldToBlock.get(oldIndex);
    if (bi === undefined) return oldIndex;
    const [s] = blocks[bi];
    const offset = oldIndex - s;
    return newStartOfBlock.get(bi) + offset;
  }

  const newInstructions = new Array(pc).fill(null);

  for (const item of layout) {
    if (item[0] === 'real') {
      const [, , s, e, newPc] = item;
      for (let k = s; k < e; k++) {
        const ins = instructions[k];
        const name = revOpmap[ins.op];
        if (_isJumpA(name)) ins.a = remap(ins.a);
        else if (_isJumpB(name)) ins.b = remap(ins.b);
        newInstructions[newPc + (k - s)] = ins;
      }
    } else if (item[0] === 'fixjump') {
      const [, bi, newPc] = item;
      const targetBi = needsFallthroughJump.get(bi);
      const targetPc = newStartOfBlock.get(targetBi);
      newInstructions[newPc] = new Instruction(opmap.JUMP, targetPc);
    } else {
      const [, length, newPc, isMelodie] = item;
      if (isMelodie) {
        const [melIns, jumpOff] = _buildMelodieTrap(proto, opmap);
        melIns[jumpOff].a = newPc;
        for (let off = 0; off < melIns.length; off++) {
          newInstructions[newPc + off] = melIns[off];
        }
      } else {
        for (let off = 0; off < length; off++) {
          newInstructions[newPc + off] = _makeJunkInstruction(rng, opmap, junkNames);
        }
      }
    }
  }

  proto.instructions = newInstructions;
}

export const FULL_COND_JUMPS = new Set(['JUMP_FALSE', 'JUMP_TRUE', 'JUMP_FALSE_NK', 'JUMP_TRUE_NK']);
export const FULL_LOOP_BRANCHES = new Set(['FOR_PREP', 'FOR_LOOP', 'TFOR_LOOP']);
export const FULL_RETURNS = new Set(['RETURN', 'RETURN_NONE']);
export const FULL_TERMINATORS = new Set(['JUMP', ...FULL_COND_JUMPS, ...FULL_LOOP_BRANCHES, ...FULL_RETURNS]);
export const FULL_JUNK_BINOPS = ['ADD', 'SUB', 'MUL', 'BAND', 'BOR', 'BXOR'];

export function flattenBytecodeFull(proto, rng, opmap, target = 'luau') {
  const revOpmap = buildRevOpmap(opmap);
  _flattenProtoFull(proto, rng, revOpmap, opmap, target);
}

function _splitBlocksFull(instructions, revOpmap) {
  const n = instructions.length;
  if (n === 0) return [];
  const leadersSet = new Set([0]);
  for (let i = 0; i < n; i++) {
    const ins = instructions[i];
    const name = revOpmap[ins.op];
    if (name === 'JUMP') {
      if (ins.a !== null && ins.a !== undefined && ins.a >= 0 && ins.a < n) leadersSet.add(ins.a);
      if (i + 1 < n) leadersSet.add(i + 1);
    } else if (FULL_COND_JUMPS.has(name) || FULL_LOOP_BRANCHES.has(name)) {
      if (ins.b !== null && ins.b !== undefined && ins.b >= 0 && ins.b < n) leadersSet.add(ins.b);
      if (i + 1 < n) leadersSet.add(i + 1);
    } else if (FULL_RETURNS.has(name)) {
      if (i + 1 < n) leadersSet.add(i + 1);
    }
  }
  const ordered = Array.from(leadersSet).filter((x) => x >= 0 && x < n).sort((a, b) => a - b);
  const blocks = [];
  for (let idx = 0; idx < ordered.length; idx++) {
    const start = ordered[idx];
    const end = idx + 1 < ordered.length ? ordered[idx + 1] : n;
    if (end > start) blocks.push([start, end]);
  }
  return blocks;
}

function _flattenProtoFull(proto, rng, revOpmap, opmap, target = 'luau') {
  for (const child of proto.protos) {
    _flattenProtoFull(child, rng, revOpmap, opmap, target);
  }

  const instructions = proto.instructions;
  const n = instructions.length;
  if (n < 4) return;

  const blocks = _splitBlocksFull(instructions, revOpmap);
  if (blocks.length < 2) return;

  const oldToBlock = new Map();
  for (let bi = 0; bi < blocks.length; bi++) {
    const [s, e] = blocks[bi];
    for (let i = s; i < e; i++) oldToBlock.set(i, bi);
  }

  const usedIds = new Set();
  function newSid() {
    while (true) {
      const sid = rng.randint(0x100000, 0x7FFFFFFE);
      if (!usedIds.has(sid)) {
        usedIds.add(sid);
        return sid;
      }
    }
  }

  const blockSids = blocks.map(() => newSid());
  const exitSid = newSid();
  const entrySid = blockSids[oldToBlock.get(0)];
  const melodieSid = newSid();
  const checkSid = newSid();

  const nReal = blocks.length;
  const nJunk = Math.min(Math.max(2, Math.floor(nReal / 2)), 6);
  const junkSids = [];
  for (let i = 0; i < nJunk; i++) junkSids.push(newSid());

  const slotBase = 0x20000000 + rng.randint(0, 0x00100000) * 8;
  const stateReg = slotBase;
  const tableReg = slotBase + 1;
  const tmpReg = slotBase + 2;
  const junkA = slotBase + 3;
  const junkB = slotBase + 4;
  const checkR0 = slotBase + 10;
  const checkR1 = slotBase + 11;
  const checkR3 = slotBase + 13;
  const checkR4 = slotBase + 14;
  const aReg = slotBase + 15;
  const bReg = slotBase + 16;
  const mReg = slotBase + 17;
  const sh1Reg = slotBase + 18;
  const sh2Reg = slotBase + 19;
  const maskReg = slotBase + 20;

  const keyM = 0x40000000;
  const keyA = rng.randint(0x1000, 0x1FFFFF);
  const keyB = rng.randint(0, 0x3FFFFFFF);
  const aSh1 = rng.randint(0, keyA);
  const aSh2 = keyA - aSh1;
  const bSh1 = rng.randint(0, 0x3FFFFFFF);
  const bSh2 = (bSh1 ^ keyB) >>> 0;

  function maskForSid(sid) {
    return Number((BigInt(sid) * BigInt(keyA) + BigInt(keyB)) % BigInt(keyM));
  }

  function k(value) {
    return proto.add_const(value);
  }

  const out = [];
  const patches = [];
  const pcPatches = [];
  const labels = new Map();

  function emit(name, a = null, b = null, c = null) {
    out.push(new Instruction(opmap[name], a, b, c));
    return out.length - 1;
  }

  function mark(name) {
    labels.set(name, out.length);
  }

  function patchField(idx, field, label) {
    patches.push([idx, field, label]);
  }

  function setState(sid) {
    emit('LOAD_CONST', stateReg, k(sid));
  }

  function toDispatch() {
    const idx = emit('JUMP', 0);
    patchField(idx, 'a', 'dispatch');
  }

  function branchTo(name, a, label) {
    const idx = emit(name, a, 0);
    patchField(idx, 'b', label);
  }

  function addScratchJunk(count) {
    for (let i = 0; i < count; i++) {
      const name = rng.choice(FULL_JUNK_BINOPS);
      emit(name, junkA, junkA, junkB);
    }
  }

  function blockLabel(bi) {
    return `B${bi}`;
  }

  function junkLabel(ji) {
    return `J${ji}`;
  }

  function sidForPc(pc) {
    if (pc === null || pc === undefined || pc < 0 || pc >= n) return exitSid;
    const bi = oldToBlock.get(pc);
    if (bi === undefined) return exitSid;
    return blockSids[bi];
  }

  mark('entry');
  emit('NEW_TABLE', tableReg);

  const tableUnits = [];
  for (let bi = 0; bi < nReal; bi++) tableUnits.push(['B', bi]);
  for (let ji = 0; ji < nJunk; ji++) tableUnits.push(['J', ji]);
  tableUnits.push(['M', 0], ['K', 0]);
  rng.shuffle(tableUnits);

  for (const [kind, idx] of tableUnits) {
    let sid;
    let label;
    if (kind === 'B') {
      sid = blockSids[idx];
      label = blockLabel(idx);
    } else if (kind === 'J') {
      sid = junkSids[idx];
      label = junkLabel(idx);
    } else if (kind === 'M') {
      sid = melodieSid;
      label = 'melodie';
    } else {
      sid = checkSid;
      label = 'anti_tamper_check';
    }
    const pcIdx = emit('LOAD_CONST', tmpReg, 0);
    pcPatches.push([pcIdx, label, sid]);
    emit('SET_FIELD', tableReg, k(sid), tmpReg);
  }
  const exitPcIdx = emit('LOAD_CONST', tmpReg, 0);
  pcPatches.push([exitPcIdx, 'exit', exitSid]);
  emit('SET_FIELD', tableReg, k(exitSid), tmpReg);

  emit('LOAD_CONST', stateReg, k(checkSid));
  toDispatch();

  mark('dispatch');
  emit('GET_TABLE', tmpReg, tableReg, stateReg);
  emit('LOAD_CONST', sh1Reg, k(aSh1));
  emit('LOAD_CONST', sh2Reg, k(aSh2));
  emit('ADD', aReg, sh1Reg, sh2Reg);
  emit('LOAD_CONST', sh1Reg, k(bSh1));
  emit('LOAD_CONST', sh2Reg, k(bSh2));
  emit('BXOR', bReg, sh1Reg, sh2Reg);
  emit('MUL', maskReg, stateReg, aReg);
  emit('ADD', maskReg, maskReg, bReg);
  emit('LOAD_CONST', mReg, k(keyM));
  emit('MOD', maskReg, maskReg, mReg);
  emit('BXOR', stateReg, tmpReg, maskReg);
  emit('JUMP_REG', stateReg);

  const layout = [];
  for (let bi = 0; bi < nReal; bi++) layout.push(['B', bi]);
  for (let ji = 0; ji < nJunk; ji++) layout.push(['J', ji]);
  rng.shuffle(layout);

  for (const [kind, idx] of layout) {
    if (kind === 'J') {
      mark(junkLabel(idx));
      emit('LOAD_CONST', junkA, k(rng.randint(1, 0xFFFF)));
      emit('LOAD_CONST', junkB, k(rng.randint(1, 0xFFFF)));
      addScratchJunk(rng.randint(3, 6));
      const targetSid = rng.choice([...blockSids, exitSid]);
      setState(targetSid);
      toDispatch();
      continue;
    }

    const bi = idx;
    mark(blockLabel(bi));
    const [start, end] = blocks[bi];
    const last = instructions[end - 1];
    const lastName = revOpmap[last.op];
    const bodyEnd = FULL_TERMINATORS.has(lastName) ? end - 1 : end;

    if (rng.random() < 0.3) {
      emit('LOAD_CONST', junkA, k(rng.randint(1, 0xFFFF)));
      emit('LOAD_CONST', junkB, k(rng.randint(1, 0xFFFF)));
      addScratchJunk(rng.randint(1, 2));
    }

    for (let i = start; i < bodyEnd; i++) {
      out.push(instructions[i]);
    }

    if (FULL_RETURNS.has(lastName)) {
      out.push(last);
      continue;
    }

    if (lastName === 'JUMP') {
      setState(sidForPc(last.a));
      toDispatch();
      continue;
    }

    if (FULL_COND_JUMPS.has(lastName) || FULL_LOOP_BRANCHES.has(lastName)) {
      const altLabel = `A${bi}`;
      branchTo(lastName, last.a, altLabel);
      setState(sidForPc(end));
      toDispatch();
      mark(altLabel);
      setState(sidForPc(last.b));
      toDispatch();
      continue;
    }

    setState(sidForPc(end));
    toDispatch();
  }

  mark('anti_tamper_check');
  const refFn = rng.choice(['print', 'type', 'tostring', 'pairs', 'ipairs', 'select']);
  const cmpStyle = rng.choice(['eq_false', 'ne_true']);
  const constEarly = rng.choice([true, false]);

  emit('LOAD_GLOBAL', checkR0, k('debug'));
  branchTo('JUMP_FALSE', checkR0, 'check_pass');
  emit('GET_FIELD', checkR1, checkR0, k('getinfo'));
  branchTo('JUMP_FALSE', checkR1, 'check_pass');

  if (constEarly) {
    emit('LOAD_CONST', checkR4, k('C'));
  }

  emit('LOAD_GLOBAL', checkR1 + 1, k(refFn));
  emit('CALL', checkR1, 1, 1);
  branchTo('JUMP_FALSE', checkR1, 'check_pass');
  emit('GET_FIELD', checkR3, checkR1, k('what'));

  if (!constEarly) {
    emit('LOAD_CONST', checkR4, k('C'));
  }

  if (cmpStyle === 'eq_false') {
    emit('EQ', checkR3, checkR3, checkR4);
    branchTo('JUMP_FALSE', checkR3, 'melodie');
  } else {
    emit('NE', checkR3, checkR3, checkR4);
    branchTo('JUMP_TRUE', checkR3, 'melodie');
  }

  if (target === 'roblox') {
    const rbxR0 = slotBase + 21;
    const rbxR1 = slotBase + 22;

    const emitTypeofIs = (globalName, typeName) => {
      const style = rng.choice(['eq_false', 'ne_true']);
      emit('LOAD_GLOBAL', rbxR0, k('typeof'));
      branchTo('JUMP_FALSE', rbxR0, 'melodie');
      emit('LOAD_GLOBAL', rbxR0 + 1, k(globalName));
      emit('CALL', rbxR0, 1, 1);
      emit('LOAD_CONST', rbxR1, k(typeName));
      if (style === 'eq_false') {
        emit('EQ', rbxR0, rbxR0, rbxR1);
        branchTo('JUMP_FALSE', rbxR0, 'melodie');
      } else {
        emit('NE', rbxR0, rbxR0, rbxR1);
        branchTo('JUMP_TRUE', rbxR0, 'melodie');
      }
    };

    const emitFieldIs = (globalName, fieldName, valueName) => {
      const style = rng.choice(['eq_false', 'ne_true']);
      emit('LOAD_GLOBAL', rbxR0, k(globalName));
      branchTo('JUMP_FALSE', rbxR0, 'melodie');
      emit('GET_FIELD', rbxR0, rbxR0, k(fieldName));
      emit('LOAD_CONST', rbxR1, k(valueName));
      if (style === 'eq_false') {
        emit('EQ', rbxR0, rbxR0, rbxR1);
        branchTo('JUMP_FALSE', rbxR0, 'melodie');
      } else {
        emit('NE', rbxR0, rbxR0, rbxR1);
        branchTo('JUMP_TRUE', rbxR0, 'melodie');
      }
    };

    const rbxChecks = [
      () => emitTypeofIs('workspace', 'Instance'),
      () => emitTypeofIs('game', 'Instance'),
      () => emitFieldIs('game', 'ClassName', 'DataModel'),
    ];
    rng.shuffle(rbxChecks);
    for (const chk of rbxChecks) chk();
  }

  mark('check_pass');
  setState(entrySid);
  toDispatch();

  mark('melodie');
  emit('LOAD_GLOBAL', checkR0, k('print'));
  emit('LOAD_CONST', checkR0 + 1, k(MELODIE_DECOY));
  emit('CALL', checkR0, 1, 0);
  setState(melodieSid);
  toDispatch();

  mark('exit');
  emit('RETURN_NONE', 0);

  for (const [idx, field, label] of patches) {
    out[idx][field] = labels.get(label);
  }
  for (const [idx, label, sid] of pcPatches) {
    out[idx].b = k((labels.get(label) ^ maskForSid(sid)) >>> 0);
  }

  proto.instructions = out;
}
