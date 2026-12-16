import { _DEFAULT_OPMAP, _hiddenStrLit } from './vm_compiler.js';

export function _getVmDialectPrims(target, genNameFn) {
  const N = genNameFn;
  const isNativeOps = target === 'lua53' || target === 'lua54' || target === 'lua55' || target === 'fivem';
  const isLuajit = target === 'luajit' || target === 'glua';
  const isLua51 = target === 'lua51';

  const bitlibV = N();
  const bandV = N();
  const borV = N();
  const bxorV = N();
  const bnotV = N();
  const lshiftV = N();
  const rshiftV = N();
  const unpackV = N();
  const packV = N();

  let prologue;
  let bandE, borE, bxorE, bnotE, lshiftE, rshiftE, idivE;

  if (isNativeOps) {
    prologue = `local ${unpackV}=table.unpack local ${packV}=table.pack `;
    bandE = (a, b) => `((${a})&(${b}))`;
    borE = (a, b) => `((${a})|(${b}))`;
    bxorE = (a, b) => `((${a})~(${b}))`;
    bnotE = (a) => `((~(${a}))&4294967295)`;
    lshiftE = (a, b) => `(((${a})<<(${b}))&4294967295)`;
    rshiftE = (a, b) => `(((({${a})&4294967295)>>(${b}))&4294967295)`;
    rshiftE = (a, b) => `((((${a})&4294967295)>>(${b}))&4294967295)`;
    idivE = (a, b) => `((${a})//(${b}))`;
  } else if (isLuajit) {
    prologue = (
      `local ${bitlibV}=bit ` +
      `local ${bandV},${borV},${bxorV},${bnotV},${lshiftV},${rshiftV}=${bitlibV}.band,${bitlibV}.bor,${bitlibV}.bxor,${bitlibV}.bnot,${bitlibV}.lshift,${bitlibV}.rshift ` +
      `local ${unpackV}=unpack ` +
      `local function ${packV}(...) return {n=select('#',...),...} end `
    );
    bandE = (a, b) => `${bandV}(${a},${b})`;
    borE = (a, b) => `${borV}(${a},${b})`;
    bxorE = (a, b) => `${bxorV}(${a},${b})`;
    bnotE = (a) => `${bnotV}(${a})`;
    lshiftE = (a, b) => `${lshiftV}(${a},${b})`;
    rshiftE = (a, b) => `${rshiftV}(${a},${b})`;
    idivE = (a, b) => `math.floor((${a})/(${b}))`;
  } else if (isLua51) {
    prologue = (
      `local ${unpackV}=unpack ` +
      `local function ${packV}(...) return {n=select('#',...),...} end ` +
      `local function ${bandV}(a,b) local r,m=0,1 a,b=a%4294967296,b%4294967296 while a>0 and b>0 do if a%2==1 and b%2==1 then r=r+m end a,b=math.floor(a/2),math.floor(b/2) m=m*2 end return r end ` +
      `local function ${borV}(a,b) local r,m=0,1 a,b=a%4294967296,b%4294967296 while a>0 or b>0 do if a%2==1 or b%2==1 then r=r+m end a,b=math.floor(a/2),math.floor(b/2) m=m*2 end return r end ` +
      `local function ${bxorV}(a,b) local r,m=0,1 a,b=a%4294967296,b%4294967296 while a>0 or b>0 do local ra,rb=a%2,b%2 if ra~=rb then r=r+m end a,b=math.floor(a/2),math.floor(b/2) m=m*2 end return r end ` +
      `local function ${bnotV}(a) return 4294967295-(a%4294967296) end ` +
      `local function ${lshiftV}(a,b) return ((a%4294967296)*(2^b))%4294967296 end ` +
      `local function ${rshiftV}(a,b) return math.floor((a%4294967296)/(2^b)) end `
    );
    bandE = (a, b) => `${bandV}(${a},${b})`;
    borE = (a, b) => `${borV}(${a},${b})`;
    bxorE = (a, b) => `${bxorV}(${a},${b})`;
    bnotE = (a) => `${bnotV}(${a})`;
    lshiftE = (a, b) => `${lshiftV}(${a},${b})`;
    rshiftE = (a, b) => `${rshiftV}(${a},${b})`;
    idivE = (a, b) => `math.floor((${a})/(${b}))`;
  } else {
    prologue = (
      `local ${bitlibV}=bit32 ` +
      `local ${bandV},${borV},${bxorV},${bnotV},${lshiftV},${rshiftV}=${bitlibV}.band,${bitlibV}.bor,${bitlibV}.bxor,${bitlibV}.bnot,${bitlibV}.lshift,${bitlibV}.rshift ` +
      `local ${unpackV}=table.unpack ` +
      `local ${packV}=table.pack `
    );
    bandE = (a, b) => `${bandV}(${a},${b})`;
    borE = (a, b) => `${borV}(${a},${b})`;
    bxorE = (a, b) => `${bxorV}(${a},${b})`;
    bnotE = (a) => `${bnotV}(${a})`;
    lshiftE = (a, b) => `${lshiftV}(${a},${b})`;
    rshiftE = (a, b) => `${rshiftV}(${a},${b})`;
    idivE = (a, b) => `math.floor((${a})/(${b}))`;
  }

  return {
    prologue,
    unpack: unpackV,
    pack: packV,
    band: bandE,
    bor: borE,
    bxor: bxorE,
    bnot: bnotE,
    lshift: lshiftE,
    rshift: rshiftE,
    idiv: idivE,
  };
}

function buildFloatBodies(target, genNameFn, p) {
  const useBuf = target === 'luau' || target === 'roblox';
  const bufScratchV = useBuf ? genNameFn() : '';
  const bufInit = useBuf ? `local ${bufScratchV}=buffer.create(8) ` : '';
  const f64Body = useBuf
    ? (
      `for ${p.j}=0,7 do buffer.writeu8(${bufScratchV},${p.j},${p.d}[${p.i}+${p.j}]) end ` +
      `return buffer.readf64(${bufScratchV},0),${p.i}+8 `
    )
    : (
      `local ${p.bytes}={} for ${p.j}=0,7 do ${p.bytes}[${p.j}+1]=${p.d}[${p.i}+${p.j}] end ${p.i}=${p.i}+8 ` +
      `local ${p.sign}=${p.bytes}[8]>=128 and 1 or 0 ` +
      `local ${p.exp}=((${p.bytes}[8]%128)*16)+math.floor(${p.bytes}[7]/16) ` +
      `local ${p.mant}=${p.bytes}[7]%16 ` +
      `for ${p.j}=6,1,-1 do ${p.mant}=${p.mant}*256+${p.bytes}[${p.j}] end ` +
      `if ${p.exp}==2047 then ` +
      `if ${p.mant}==0 then return (${p.sign}==1 and -math.huge or math.huge),${p.i} ` +
      `else return (0/0),${p.i} end end ` +
      `local ${p.n} ` +
      `if ${p.exp}==0 then ${p.n}=${p.mant}*(2^(-1074)) ` +
      `else ${p.n}=(1+${p.mant}*(2^(-52)))*(2^(${p.exp}-1023)) end ` +
      `return (${p.sign}==1 and -${p.n} or ${p.n}),${p.i} `
    );
  const f32Body = useBuf
    ? (
      `for ${p.j}=0,3 do buffer.writeu8(${bufScratchV},${p.j},${p.d}[${p.i}+${p.j}]) end ` +
      `return buffer.readf32(${bufScratchV},0),${p.i}+4 `
    )
    : (
      `local ${p.f32b}={} for ${p.j}=0,3 do ${p.f32b}[${p.j}+1]=${p.d}[${p.i}+${p.j}] end ${p.i}=${p.i}+4 ` +
      `local ${p.f32sign}=${p.f32b}[4]>=128 and 1 or 0 ` +
      `local ${p.f32exp}=((${p.f32b}[4]%128)*2)+math.floor(${p.f32b}[3]/128) ` +
      `local ${p.f32mant}=((${p.f32b}[3]%128)*65536)+(${p.f32b}[2]*256)+${p.f32b}[1] ` +
      `if ${p.f32exp}==255 then ` +
      `if ${p.f32mant}==0 then return (${p.f32sign}==1 and -math.huge or math.huge),${p.i} ` +
      `else return (0/0),${p.i} end end ` +
      `local ${p.f32n} ` +
      `if ${p.f32exp}==0 then ${p.f32n}=${p.f32mant}*(2^(-149)) ` +
      `else ${p.f32n}=(1+${p.f32mant}*(2^(-23)))*(2^(${p.f32exp}-127)) end ` +
      `return (${p.f32sign}==1 and -${p.f32n} or ${p.f32n}),${p.i} `
    );
  return { bufInit, f64Body, f32Body };
}

function createSharedOpHelpers(rng, prims, v) {
  const { band: bandE, bor: borE, bxor: bxorE, bnot: bnotE, lshift: lshiftE, rshift: rshiftE, idiv: idivE } = prims;

  function binOpVariants(symbol, commutative) {
    const variants = [
      `${v.setreg}(${v.a2},${v.getreg}(${v.b2})${symbol}${v.getreg}(${v.c2})) `,
      `local ${v.x}=${v.getreg}(${v.c2}) ${v.setreg}(${v.a2},${v.getreg}(${v.b2})${symbol}${v.x}) `,
      `local ${v.x}=${v.getreg}(${v.b2}) ${v.setreg}(${v.a2},${v.x}${symbol}${v.getreg}(${v.c2})) `,
    ];
    if (commutative) {
      variants.push(`${v.setreg}(${v.a2},${v.getreg}(${v.c2})${symbol}${v.getreg}(${v.b2})) `);
    }
    return variants;
  }

  function callOpVariants(fn, commutative) {
    const gb = `${v.getreg}(${v.b2})`;
    const gc = `${v.getreg}(${v.c2})`;
    const variants = [
      `${v.setreg}(${v.a2},${fn(gb, gc)}) `,
      `local ${v.x}=${gc} ${v.setreg}(${v.a2},${fn(gb, v.x)}) `,
      `local ${v.x}=${gb} ${v.setreg}(${v.a2},${fn(v.x, gc)}) `,
    ];
    if (commutative) {
      variants.push(`${v.setreg}(${v.a2},${fn(gc, gb)}) `);
    }
    return variants;
  }

  function unaryOpVariants(exprFn) {
    const gb = `${v.getreg}(${v.b2})`;
    return [
      `${v.setreg}(${v.a2},${exprFn(gb)}) `,
      `local ${v.x}=${gb} ${v.setreg}(${v.a2},${exprFn(v.x)}) `,
    ];
  }

  function logicAndVariants() {
    const gb = `${v.getreg}(${v.b2})`;
    const gc = `${v.getreg}(${v.c2})`;
    return [
      `if not ${gb} then ${v.setreg}(${v.a2},${gb}) else ${v.setreg}(${v.a2},${gc}) end `,
      `local ${v.x}=${gb} if ${v.x} then ${v.setreg}(${v.a2},${gc}) else ${v.setreg}(${v.a2},${v.x}) end `,
    ];
  }

  function logicOrVariants() {
    const gb = `${v.getreg}(${v.b2})`;
    const gc = `${v.getreg}(${v.c2})`;
    return [
      `if ${gb} then ${v.setreg}(${v.a2},${gb}) else ${v.setreg}(${v.a2},${gc}) end `,
      `local ${v.x}=${gb} if ${v.x} then ${v.setreg}(${v.a2},${v.x}) else ${v.setreg}(${v.a2},${gc}) end `,
    ];
  }

  function eqneVariants(symbol) {
    const gb = `${v.getreg}(${v.b2})`;
    const gc = `${v.getreg}(${v.c2})`;
    return [
      `${v.setreg}(${v.a2},(${gb}${symbol}${gc})) `,
      `local ${v.x}=${gc} ${v.setreg}(${v.a2},(${gb}${symbol}${v.x})) `,
      `local ${v.x}=${gb} ${v.setreg}(${v.a2},(${v.x}${symbol}${gc})) `,
      `${v.setreg}(${v.a2},(${gc}${symbol}${gb})) `,
    ];
  }

  function orderedVariants(symbol, mirrorSymbol) {
    const gb = `${v.getreg}(${v.b2})`;
    const gc = `${v.getreg}(${v.c2})`;
    return [
      `${v.setreg}(${v.a2},(${gb}${symbol}${gc})) `,
      `local ${v.x}=${gc} ${v.setreg}(${v.a2},(${gb}${symbol}${v.x})) `,
      `local ${v.x}=${gb} ${v.setreg}(${v.a2},(${v.x}${symbol}${gc})) `,
      `${v.setreg}(${v.a2},(${gc}${mirrorSymbol}${gb})) `,
    ];
  }

  function makeOpBody(opName) {
    if (opName === 'ADD') return rng.choice(binOpVariants('+', true));
    if (opName === 'SUB') return rng.choice(binOpVariants('-', false));
    if (opName === 'MUL') return rng.choice(binOpVariants('*', true));
    if (opName === 'DIV') return rng.choice(binOpVariants('/', false));
    if (opName === 'MOD') return rng.choice(binOpVariants('%', false));
    if (opName === 'POW') return rng.choice(binOpVariants('^', false));
    if (opName === 'CONCAT') return rng.choice(binOpVariants('..', false));
    if (opName === 'IDIV') return rng.choice(callOpVariants(idivE, false));
    if (opName === 'BAND') return rng.choice(callOpVariants(bandE, true));
    if (opName === 'BOR') return rng.choice(callOpVariants(borE, true));
    if (opName === 'BXOR') return rng.choice(callOpVariants(bxorE, true));
    if (opName === 'SHL') return rng.choice(callOpVariants(lshiftE, false));
    if (opName === 'SHR') return rng.choice(callOpVariants(rshiftE, false));
    if (opName === 'UNM') return rng.choice(unaryOpVariants((val) => `-${val}`));
    if (opName === 'LEN') return rng.choice(unaryOpVariants((val) => `#${val}`));
    if (opName === 'NOT') return rng.choice(unaryOpVariants((val) => `not ${val}`));
    if (opName === 'BNOT') return rng.choice(unaryOpVariants(bnotE));
    if (opName === 'AND') return rng.choice(logicAndVariants());
    if (opName === 'OR') return rng.choice(logicOrVariants());
    if (opName === 'EQ') return rng.choice(eqneVariants('=='));
    if (opName === 'NE') return rng.choice(eqneVariants('~='));
    if (opName === 'LT') return rng.choice(orderedVariants('<', '>'));
    if (opName === 'LE') return rng.choice(orderedVariants('<=', '>='));
    if (opName === 'GT') return rng.choice(orderedVariants('>', '<'));
    if (opName === 'GE') return rng.choice(orderedVariants('>=', '<='));
    return '';
  }

  return makeOpBody;
}

function buildOpHandlerFactory(rng, prims, v, makeOpBody, trapFnV) {
  const arithOps = new Set([
    'ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'POW', 'CONCAT', 'IDIV',
    'BAND', 'BOR', 'BXOR', 'BNOT', 'SHL', 'SHR',
    'UNM', 'LEN', 'NOT', 'AND', 'OR',
    'EQ', 'NE', 'LT', 'LE', 'GT', 'GE',
  ]);
  return function buildOpHandler(opName) {
    let body;
    if (arithOps.has(opName)) {
      body = makeOpBody(opName);
    } else if (opName === 'LOAD_CONST') {
      body = rng.randint(0, 1) === 0
        ? `${v.setreg}(${v.a2},${v.consts}[${v.b2}+1]) `
        : `local ${v.x}=${v.consts}[${v.b2}+1] ${v.setreg}(${v.a2},${v.x}) `;
    } else if (opName === 'LOAD_VAR' || opName === 'MOVE') {
      body = rng.randint(0, 1) === 0
        ? `${v.setreg}(${v.a2},${v.getreg}(${v.b2})) `
        : `local ${v.x}=${v.getreg}(${v.b2}) ${v.setreg}(${v.a2},${v.x}) `;
    } else if (opName === 'SET_VAR') {
      body = rng.randint(0, 1) === 0
        ? `${v.setreg}(${v.b2},${v.getreg}(${v.a2})) `
        : `local ${v.x}=${v.getreg}(${v.a2}) ${v.setreg}(${v.b2},${v.x}) `;
    } else if (opName === 'LOAD_GLOBAL') {
      body = rng.randint(0, 1) === 0
        ? `${v.setreg}(${v.a2},${v.env}[${v.consts}[${v.b2}+1]]) `
        : `local ${v.x}=${v.consts}[${v.b2}+1] ${v.setreg}(${v.a2},${v.env}[${v.x}]) `;
    } else if (opName === 'SET_GLOBAL') {
      body = rng.randint(0, 1) === 0
        ? `${v.env}[${v.consts}[${v.a2}+1]]=${v.getreg}(${v.b2}) `
        : `local ${v.x}=${v.consts}[${v.a2}+1] ${v.env}[${v.x}]=${v.getreg}(${v.b2}) `;
    } else if (opName === 'LOAD_UPVAL') {
      body = `local ${v.x}=${v.ubox}[${v.b2}] if ${v.x} then ${v.setreg}(${v.a2},${v.x}.v) else ${v.setreg}(${v.a2},nil) end `;
    } else if (opName === 'SET_UPVAL') {
      body = `local ${v.x}=${v.ubox}[${v.a2}] if ${v.x} then ${v.x}.v=${v.getreg}(${v.b2}) end `;
    } else if (opName === 'GET_TABLE') {
      body = rng.randint(0, 1) === 0
        ? `${v.setreg}(${v.a2},${v.getreg}(${v.b2})[${v.getreg}(${v.c2})]) `
        : `local ${v.t}=${v.getreg}(${v.b2}) local ${v.x}=${v.getreg}(${v.c2}) ${v.setreg}(${v.a2},${v.t}[${v.x}]) `;
    } else if (opName === 'SET_TABLE') {
      body = rng.randint(0, 1) === 0
        ? `${v.getreg}(${v.a2})[${v.getreg}(${v.b2})]=${v.getreg}(${v.c2}) `
        : `local ${v.t}=${v.getreg}(${v.a2}) local ${v.x}=${v.getreg}(${v.b2}) ${v.t}[${v.x}]=${v.getreg}(${v.c2}) `;
    } else if (opName === 'NEW_TABLE') {
      body = `${v.setreg}(${v.a2},{}) `;
    } else if (opName === 'SET_LIST') {
      body = `${v.getreg}(${v.a2})[${v.consts}[${v.b2}+1]]=${v.getreg}(${v.c2}) `;
    } else if (opName === 'SET_LIST_MULTI') {
      body = (
        `local ${v.jj}=${v.b2} local ${v.kk}=${v.consts}[${v.c2}+1] ` +
        `local ${v.t}=${v.getreg}(${v.a2}) ` +
        `while ${v.jj}<${v.vtop} do ${v.t}[${v.kk}]=${v.getreg}(${v.jj}) ${v.kk}=${v.kk}+1 ${v.jj}=${v.jj}+1 end `
      );
    } else if (opName === 'GET_FIELD') {
      body = rng.randint(0, 1) === 0
        ? `${v.setreg}(${v.a2},${v.getreg}(${v.b2})[${v.consts}[${v.c2}+1]]) `
        : `local ${v.t}=${v.getreg}(${v.b2}) ${v.setreg}(${v.a2},${v.t}[${v.consts}[${v.c2}+1]]) `;
    } else if (opName === 'SET_FIELD') {
      body = rng.randint(0, 1) === 0
        ? `${v.getreg}(${v.a2})[${v.consts}[${v.b2}+1]]=${v.getreg}(${v.c2}) `
        : `local ${v.t}=${v.getreg}(${v.a2}) ${v.t}[${v.consts}[${v.b2}+1]]=${v.getreg}(${v.c2}) `;
    } else if (opName === 'JUMP') {
      body = rng.randint(0, 1) === 0 ? `${v.pc}=${v.a2}+1 ` : `${v.pc}=1+${v.a2} `;
    } else if (opName === 'JUMP_REG') {
      body = `${v.pc}=(${v.getreg}(${v.a2}) or #${v.ins})+1 `;
    } else if (opName === 'JUMP_FALSE' || opName === 'JUMP_FALSE_NK') {
      body = rng.randint(0, 1) === 0
        ? `if not ${v.getreg}(${v.a2}) then ${v.pc}=${v.b2}+1 end `
        : `local ${v.x}=${v.getreg}(${v.a2}) if not ${v.x} then ${v.pc}=${v.b2}+1 end `;
    } else if (opName === 'JUMP_TRUE' || opName === 'JUMP_TRUE_NK') {
      body = rng.randint(0, 1) === 0
        ? `if ${v.getreg}(${v.a2}) then ${v.pc}=${v.b2}+1 end `
        : `local ${v.x}=${v.getreg}(${v.a2}) if ${v.x} then ${v.pc}=${v.b2}+1 end `;
    } else if (opName === 'CALL') {
      body = (
        `local ${v.fnv}=${v.getreg}(${v.a2}) local ${v.nargs2}=${v.b2} local ${v.nret}=${v.c2} ` +
        `local ${v.callargs}={} local ${v.ncallargs}=0 ` +
        `if ${v.nargs2}==255 then ` +
        `local ${v.jj}=${v.a2}+1 local ${v.kk}=1 while ${v.jj}<${v.vtop} do ${v.callargs}[${v.kk}]=${v.getreg}(${v.jj}) ${v.jj}=${v.jj}+1 ${v.kk}=${v.kk}+1 end ` +
        `${v.ncallargs}=${v.kk}-1 ` +
        `else for ${v.jj}=1,${v.nargs2} do ${v.callargs}[${v.jj}]=${v.getreg}(${v.a2}+${v.jj}) end ${v.ncallargs}=${v.nargs2} end ` +
        `if type(${v.fnv})=='function' then ` +
        `if ${v.idchk}(${v.fnv}) then ${v.detectTaint}for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end return end ` +
        `local ${v.res}=${prims.pack}(${v.fnv}(${prims.unpack}(${v.callargs},1,${v.ncallargs}))) ` +
        `if ${v.nret}==255 then ` +
        `for ${v.jj}=1,${v.res}.n do ${v.setreg}(${v.a2}+${v.jj}-1,${v.res}[${v.jj}]) end ` +
        `${v.setreg}(${v.a2}+${v.res}.n,nil) ` +
        `${v.vtop}=${v.a2}+${v.res}.n ` +
        `elseif ${v.nret}>0 then ${v.setreg}(${v.a2},${v.res}[1]) end ` +
        `else error('attempt to call a '..type(${v.fnv})..' value',0) end `
      );
    } else if (opName === 'CALL_METHOD') {
      body = (
        `local ${v.objv}=${v.getreg}(${v.a2}) local ${v.mkey}=${v.consts}[${v.b2}+1] ` +
        `local ${v.rawc}=${v.c2} local ${v.multi}=false ` +
        `if ${v.rawc}>=256 then ${v.multi}=true ${v.rawc}=${v.rawc}-256 end ` +
        `local ${v.nargs2}=${v.rawc} ` +
        `local ${v.mfn}=${v.objv}[${v.mkey}] ` +
        `local ${v.callargs}={${v.objv}} local ${v.ncallargs}=1 ` +
        `if ${v.nargs2}==255 then ` +
        `local ${v.jj}=${v.a2}+1 local ${v.kk}=2 while ${v.jj}<${v.vtop} do ${v.callargs}[${v.kk}]=${v.getreg}(${v.jj}) ${v.jj}=${v.jj}+1 ${v.kk}=${v.kk}+1 end ` +
        `${v.ncallargs}=${v.kk}-1 ` +
        `else for ${v.jj}=1,${v.nargs2} do ${v.callargs}[${v.jj}+1]=${v.getreg}(${v.a2}+${v.jj}) end ${v.ncallargs}=1+${v.nargs2} end ` +
        `if type(${v.mfn})=='function' then ` +
        `if ${v.idchk}(${v.mfn}) then ${v.detectTaint}for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end return end ` +
        `local ${v.res}=${prims.pack}(${v.mfn}(${prims.unpack}(${v.callargs},1,${v.ncallargs}))) ` +
        `if ${v.multi} then ` +
        `for ${v.jj}=1,${v.res}.n do ${v.setreg}(${v.a2}+${v.jj}-1,${v.res}[${v.jj}]) end ` +
        `${v.setreg}(${v.a2}+${v.res}.n,nil) ` +
        `${v.vtop}=${v.a2}+${v.res}.n ` +
        `elseif ${v.res}.n>=1 then ${v.setreg}(${v.a2},${v.res}[1]) end ` +
        `else error('attempt to call a '..type(${v.mfn})..' value',0) end `
      );
    } else if (opName === 'RETURN') {
      body = (
        `local ${v.rbb}=${v.a2} local ${v.nret}=${v.b2} ` +
        `if ${v.nret}==1 then local ${v.res}=${v.getreg}(${v.rbb}) for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end return ${v.res} ` +
        `elseif ${v.nret}==0 then for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end return ` +
        `elseif ${v.nret}==255 then ` +
        `local ${v.res}={} local ${v.jj}=0 ` +
        `while ${v.rbb}+${v.jj}<${v.vtop} do ${v.res}[${v.jj}+1]=${v.getreg}(${v.rbb}+${v.jj}) ${v.jj}=${v.jj}+1 end ` +
        `for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end ` +
        `return ${prims.unpack}(${v.res}) ` +
        `else local ${v.res}={} for ${v.jj}=0,${v.nret}-1 do ${v.res}[${v.jj}+1]=${v.getreg}(${v.rbb}+${v.jj}) end ` +
        `for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end ` +
        `return ${prims.unpack}(${v.res}) end `
      );
    } else if (opName === 'RETURN_NONE') {
      body = `for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end return `;
    } else if (opName === 'VARARG') {
      body = (
        `local ${v.nret}=${v.b2} ` +
        `if ${v.nret}==255 then for ${v.jj}=1,${v.van} do ${v.setreg}(${v.a2}+${v.jj}-1,${v.va}[${v.jj}]) end ` +
        `${v.setreg}(${v.a2}+${v.van},nil) ` +
        `${v.vtop}=${v.a2}+${v.van} ` +
        `elseif ${v.nret}==1 then ${v.setreg}(${v.a2},${v.va}[1]) end `
      );
    } else if (opName === 'CLOSURE') {
      body = (
        `local ${v.cp}=${v.protos}[${v.b2}+1] ` +
        `local ${v.childubox}={} ` +
        `for ${v.ii}=1,#${v.cp}.${v.f_up} do ` +
        `local ${v.ud}=${v.cp}.${v.f_up}[${v.ii}] ` +
        `if ${v.ud}.kind==0 then ${v.childubox}[${v.ii}-1]=${v.boxreg}(${v.ud}.idx) ` +
        `else ${v.childubox}[${v.ii}-1]=${v.ubox}[${v.ud}.idx] end ` +
        `end ` +
        `${v.setreg}(${v.a2},function(...) return ${v.exec}(${v.cp},${v.childubox},...) end) `
      );
    } else if (opName === 'FOR_PREP') {
      body = (
        `local ${v.iv}=${v.getreg}(${v.a2}) local ${v.lim}=${v.getreg}(${v.a2}+1) local ${v.st}=${v.getreg}(${v.a2}+2) ` +
        `if not((${v.st}>0 and ${v.iv}<=${v.lim}) or (${v.st}<0 and ${v.iv}>=${v.lim})) then ${v.pc}=${v.b2}+1 ` +
        `else ${v.setreg}(${v.a2}+3,${v.iv}) end `
      );
    } else if (opName === 'FOR_LOOP') {
      body = (
        `local ${v.iv}=${v.getreg}(${v.a2}+3)+${v.getreg}(${v.a2}+2) ` +
        `local ${v.lim}=${v.getreg}(${v.a2}+1) local ${v.st}=${v.getreg}(${v.a2}+2) ` +
        `if (${v.st}>0 and ${v.iv}<=${v.lim}) or (${v.st}<0 and ${v.iv}>=${v.lim}) then ${v.setreg}(${v.a2}+3,${v.iv}) ${v.pc}=${v.b2}+1 end `
      );
    } else if (opName === 'TFOR_CALL') {
      body = (
        `local ${v.itf}=${v.getreg}(${v.a2}) local ${v.stt}=${v.getreg}(${v.a2}+1) local ${v.ctl}=${v.getreg}(${v.a2}+2) ` +
        `if ${v.c2}==1 then local ${v.r1}=${v.itf}(${v.stt},${v.ctl}) ${v.setreg}(${v.a2}+3,${v.r1}) ${v.setreg}(${v.a2}+2,${v.r1}) ` +
        `elseif ${v.c2}==2 then local ${v.r1},${v.r2}=${v.itf}(${v.stt},${v.ctl}) ${v.setreg}(${v.a2}+4,${v.r2}) ${v.setreg}(${v.a2}+3,${v.r1}) ${v.setreg}(${v.a2}+2,${v.r1}) ` +
        `else local ${v.res}=${prims.pack}(${v.itf}(${v.stt},${v.ctl})) ` +
        `for ${v.jj}=1,${v.c2} do ${v.setreg}(${v.a2}+2+${v.jj},${v.res}[${v.jj}]) end ` +
        `${v.setreg}(${v.a2}+2,${v.res}[1]) end `
      );
    } else if (opName === 'TFOR_LOOP') {
      body = `if ${v.getreg}(${v.a2})==nil then ${v.pc}=${v.b2}+1 end `;
    } else if (opName === 'CLOSE_UPVAL') {
      body = `local ${v.x}=${v.rb}[${v.a2}] if ${v.x}~=nil then ${v.vr}[${v.a2}]=${v.x}.v ${v.rb}[${v.a2}]=nil end `;
    } else {
      body = `${trapFnV}() `;
    }
    if (opName !== 'RETURN' && opName !== 'RETURN_NONE' && rng.random() < 0.35) {
      body = `if ${v.pc}>=1 then ${body}end `;
    }
    return body;
  };
}

function buildDecoyHandlerFactory(rng, v) {
  return function buildDecoyHandler() {
    const kind = rng.randint(0, 4);
    if (kind === 0) return `local ${v.x}=${v.getreg}(${v.b2}) ${v.setreg}(${v.a2},${v.x}) `;
    if (kind === 1) return `local ${v.x}=${v.consts}[${v.b2}+1] ${v.setreg}(${v.a2},${v.x}) `;
    if (kind === 2) return `if not ${v.getreg}(${v.a2}) then ${v.pc}=${v.b2}+1 end `;
    if (kind === 3) return `${v.setreg}(${v.a2},(${v.getreg}(${v.b2}) or 0)+(${v.getreg}(${v.c2}) or 0)) `;
    return `local ${v.t}=${v.getreg}(${v.b2}) if type(${v.t})=='table' then ${v.setreg}(${v.a2},${v.t}[${v.c2}]) end `;
  };
}

function buildBst(items, pOp2, trapFnV) {
  const n = items.length;
  if (n === 0) return `${trapFnV}() `;
  if (n <= 12) {
    const parts = [];
    for (let idxItem = 0; idxItem < items.length; idxItem++) {
      const [oVal, bCode] = items[idxItem];
      const kw = idxItem === 0 ? 'if' : 'elseif';
      parts.push(`${kw} ${pOp2}==${oVal} then ${bCode}`);
    }
    parts.push(`else ${trapFnV}() end `);
    return parts.join('');
  }
  const chunkSize = Math.max(8, Math.floor((n + 7) / 8));
  const chunks = [];
  for (let i = 0; i < n; i += chunkSize) chunks.push(items.slice(i, i + chunkSize));
  const parts = [];
  for (let idxC = 0; idxC < chunks.length; idxC++) {
    const ch = chunks[idxC];
    if (idxC === 0) {
      const pivot = chunks[1][0][0];
      parts.push(`if ${pOp2}<${pivot} then ${buildBst(ch, pOp2, trapFnV)}`);
    } else if (idxC < chunks.length - 1) {
      const pivot = chunks[idxC + 1][0][0];
      parts.push(`elseif ${pOp2}<${pivot} then ${buildBst(ch, pOp2, trapFnV)}`);
    } else {
      parts.push(`else ${buildBst(ch, pOp2, trapFnV)}end `);
    }
  }
  return parts.join('');
}

function buildIdchkCode(v) {
  return (
    `local function ${v.idchk}(${v.p_idfn}) ` +
    `if type(${v.p_idfn})~='function' then return false end ` +
    `if debug and debug.info then ` +
    `local ${v.p_idok1},${v.p_idsrc}=pcall(debug.info,${v.p_idfn},'s') ` +
    `if ${v.p_idok1} and ${v.p_idsrc}=='[C]' then ` +
    `if debug.getupvalues then ` +
    `local ${v.p_idok2},${v.p_idups}=pcall(debug.getupvalues,${v.p_idfn}) ` +
    `if ${v.p_idok2} and type(${v.p_idups})=='table' and next(${v.p_idups})~=nil then return true end ` +
    `end ` +
    `if islclosure then ` +
    `local ${v.p_idok3},${v.p_idisl}=pcall(islclosure,${v.p_idfn}) ` +
    `if ${v.p_idok3} and ${v.p_idisl} then return true end ` +
    `end ` +
    `if is_synapse_function then ` +
    `local ${v.p_idok4},${v.p_idisf}=pcall(is_synapse_function,${v.p_idfn}) ` +
    `if ${v.p_idok4} and ${v.p_idisf} then return true end ` +
    `end ` +
    `end ` +
    `elseif debug and debug.getinfo then ` +
    `local ${v.p_idok1},${v.p_idsrc}=pcall(debug.getinfo,${v.p_idfn},'S') ` +
    `if ${v.p_idok1} and type(${v.p_idsrc})=='table' and (${v.p_idsrc}.short_src=='[C]' or ${v.p_idsrc}.what=='C') then ` +
    `if debug.getupvalues then ` +
    `local ${v.p_idok2},${v.p_idups}=pcall(debug.getupvalues,${v.p_idfn}) ` +
    `if ${v.p_idok2} and type(${v.p_idups})=='table' and next(${v.p_idups})~=nil then return true end ` +
    `end ` +
    `end ` +
    `end ` +
    `return false end `
  );
}

function allocVmNames(N, detectVar) {
  return {
    data_v: N(), u16_v: N(), u16s_v: N(), ldc_v: N(),
    ldi_v: N(), ldp_v: N(), consts: N(),
    protos: N(), env: N(), mk_v: N(), fn_v: N(),
    args_v: N(), i_v: N(), j_v: N(), nargs_v: N(),
    exec: N(),
    ok_v: N(), err_v: N(),
    ubox: N(), upidx_v: N(),
    d: N(), i: N(), v: N(), t: N(), j: N(), s: N(), k: N(),
    bytes: N(), sign: N(), exp: N(), mant: N(), n: N(), ln: N(),
    f32b: N(), f32sign: N(), f32exp: N(), f32mant: N(), f32n: N(),
    raw: N(), newstate: N(), mask: N(), op: N(), a: N(), b: N(), cc: N(), o: N(),
    rstate: N(), rprev: N(),
    isvararg: N(), params: N(), nupvals: N(), updescs: N(), kind: N(), idx: N(),
    loopu: N(), loopp: N(),
    nprotos: N(), p_protos: N(), sz: N(), p: N(), ni: N(),
    nconsts: N(), p_consts: N(), ci: N(), cv: N(),
    nins: N(), pseed: N(), ins: N(), ii: N(), iv: N(), ns: N(), np: N(),
    p_ubox: N(), vr: N(), rb: N(), args: N(), nargs: N(), va: N(), van: N(),
    x: N(), val: N(), r: N(),
    pc: N(), rd: N(), op2: N(), a2: N(), b2: N(), c2: N(),
    fnv: N(), nargs2: N(), nret: N(), callargs: N(), ncallargs: N(), jj: N(), kk: N(), res: N(),
    idchk: N(), p_idfn: N(), p_idok1: N(), p_idsrc: N(), p_idok2: N(), p_idups: N(), p_idok3: N(), p_idisl: N(), p_idok4: N(), p_idisf: N(),
    detectTaint: detectVar ? `${detectVar}=true ` : '',
    objv: N(), mkey: N(), rawc: N(), multi: N(), mfn: N(),
    cp: N(), childubox: N(), ud: N(), itf: N(), stt: N(), ctl: N(), r1: N(), r2: N(),
    rbb: N(), getreg: N(), setreg: N(), boxreg: N(), proto: N(),
    vtop: N(),
    lim: N(), st: N(),
    regparam: N(),
    tj1: N(), tj2: N(), tj3: N(),
    cblen: N(), cbb: N(), cbi: N(), pseed2: N(), rstate2: N(), rprev2: N(),
    smv: N(),
    p_chk: N(), chk_v: N(), p_pc2: N(), p_exec_canary: N(), p_canary_ok: N(),
    p_ti: N(), p_cnow: N(),
    p_trapidx: N(), f_trap: N(), f_va: N(), f_pr: N(), f_up: N(), f_pt: N(), f_ct: N(), f_in: N(),
    p_strref: N(), p_strpool: N(), p_poolseed: N(), p_poollen: N(), p_poolraw: N(),
    p_poolcount: N(), p_poolidx: N(), p_poolslen: N(), p_poolstr: N(), p_poolst: N(), p_poolpv: N(),
    p_bodystart: N(), p_pst: N(), p_ppv: N(), p_ns: N(), p_mk: N(),
    dec_v: N(),
    p_marker: N(), p_dmarker: N(), p_opslen: N(), p_dictlen: N(),
    p_opsbytes: N(), p_dictbytes: N(), p_rst: N(), p_rpv: N(),
    p_dictionary: N(), p_dn: N(), p_dplen: N(), p_dflat: N(), p_dfi: N(), p_dpat: N(),
    p_flatstream: N(), p_fi: N(), p_ops: N(), p_didx: N(), p_dcount: N(), p_dk: N(),
    p_rlei: N(), p_rop: N(), p_rcount: N(), p_rk: N(),
    p_out: N(), p_rv: N(),
    p_fdictmarker: N(), p_fielddictlen: N(), p_fielddictbytes: N(), p_fielddict: N(),
    p_fdn: N(), p_fdfi: N(), p_fdop: N(), p_fdflen: N(), p_fdfields: N(), p_fdk: N(),
    p_fieldslen: N(), p_fieldsbytes: N(), p_fpos: N(),
    p_logops: N(), p_lk: N(), p_lo: N(), p_fdidx: N(), p_fdent: N(),
    c_raw_v: N(),
    uv_v: N(), euv_v: N(),
    p_eseed: N(), p_estate: N(), p_eprev: N(), p_eres: N(), p_esh: N(),
    p_eraw: N(), p_enewstate: N(), p_emask: N(), p_eb: N(),
    p_zz: N(), p_zsh: N(), p_zb: N(),
  };
}

export function bytecodeToLua(bytecode, rng, genNameFn, opmap = null, dataExpr = null, detectVar = null, keyExpr = null, target = 'luau') {
  const N = genNameFn;
  const prims = _getVmDialectPrims(target, N);
  const { prologue, band: bandE, bxor: bxorE, lshift: lshiftE, idiv: idivE } = prims;
  const v = allocVmNames(N, detectVar);

  const chkMod = 2147483648;
  const chkCOp = rng.randint(1000, 9999);
  const chkCA = rng.randint(10000, 999999);
  const chkCB = rng.randint(1000000, 99999999);
  const chkCCc = rng.randint(100000000, 999999999);
  const chkCAdd = rng.randint(1000000000, 4294967295);
  const canaryWindow = rng.randint(768, 2048);
  const canaryBudget = Number((canaryWindow * rng.uniform(0.0008, 0.0016) + rng.uniform(0.25, 0.55)).toFixed(4));

  const om = opmap !== null ? opmap : _DEFAULT_OPMAP;
  const O = (name) => om[name].map((val) => `${v.op2}==${val}`).join(' or ');
  const OV = (name) => om[name][0];

  const makeOpBody = createSharedOpHelpers(rng, prims, v);

  const usedOpNums = new Set();
  for (const vals of Object.values(om)) {
    for (const val of vals) usedOpNums.add(val);
  }
  const freeOpNums = [];
  for (let x = 0; x < 256; x++) {
    if (!usedOpNums.has(x)) freeOpNums.push(x);
  }
  rng.shuffle(freeOpNums);
  const decoyOpNums = freeOpNums.slice(0, Math.min(14, freeOpNums.length));

  const AB2 = `${v.a},${v.i}=${v.uv_v}(${v.d},${v.i}) ${v.b},${v.i}=${v.uv_v}(${v.d},${v.i}) `;
  const AB2C = `${v.a},${v.i}=${v.uv_v}(${v.d},${v.i}) ${v.b},${v.i}=${v.uv_v}(${v.d},${v.i}) ${v.cc},${v.i}=${v.uv_v}(${v.d},${v.i}) `;
  const A2 = `${v.a},${v.i}=${v.uv_v}(${v.d},${v.i}) `;

  const fmtMask = rng.randint(17, 240);
  const fmtTblV = N();
  const fmtV = N();
  const fmtEntries = [];
  const ab2Ops = new Set(['LOAD_CONST', 'LOAD_VAR', 'SET_VAR', 'LOAD_GLOBAL', 'SET_GLOBAL', 'CLOSURE', 'LOAD_UPVAL', 'SET_UPVAL', 'RETURN', 'VARARG', 'JUMP_FALSE', 'JUMP_TRUE', 'JUMP_FALSE_NK', 'JUMP_TRUE_NK', 'UNM', 'LEN', 'NOT', 'BNOT', 'FOR_PREP', 'FOR_LOOP', 'TFOR_LOOP', 'DUP', 'MOVE']);
  const ab2cOps = new Set(['GET_TABLE', 'SET_TABLE', 'SET_LIST', 'SET_LIST_MULTI', 'GET_FIELD', 'SET_FIELD', 'ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'POW', 'CONCAT', 'IDIV', 'AND', 'OR', 'BAND', 'BOR', 'BXOR', 'SHL', 'SHR', 'EQ', 'NE', 'LT', 'LE', 'GT', 'GE', 'CALL', 'CALL_METHOD', 'TFOR_CALL']);
  for (const [opName, vals] of Object.entries(om)) {
    const fc = ab2Ops.has(opName) ? 2 : (ab2cOps.has(opName) ? 3 : 1);
    for (const val of vals) fmtEntries.push([val, fc ^ fmtMask]);
  }
  for (const dv of decoyOpNums) {
    fmtEntries.push([dv, rng.randint(1, 3) ^ fmtMask]);
  }
  rng.shuffle(fmtEntries);
  const fmtTblDecl = `local ${fmtTblV}={${fmtEntries.map(([k, val]) => `[${k}]=${val}`).join(',')}} `;

  const ldiCases = () => (
    `local ${fmtV}=${bxorE(`${fmtTblV}[${v.o}]`, fmtMask)} ` +
    `if ${fmtV}==2 then ${AB2}` +
    `elseif ${fmtV}==3 then ${AB2C}` +
    `else ${A2}end `
  );

  const dexpr = dataExpr !== null ? dataExpr : '{}';
  const { bufInit, f64Body, f32Body } = buildFloatBodies(target, genNameFn, v);

  const trapFnV = genNameFn();
  const buildOpHandler = buildOpHandlerFactory(rng, prims, v, makeOpBody, trapFnV);
  const buildDecoyHandler = buildDecoyHandlerFactory(rng, v);

  const dispatchItems = [];
  for (const [opName, opVals] of Object.entries(om)) {
    const vals = Array.isArray(opVals) ? opVals : [opVals];
    for (const ov of vals) dispatchItems.push([ov, buildOpHandler(opName)]);
  }
  for (const dv of decoyOpNums) dispatchItems.push([dv, buildDecoyHandler()]);
  dispatchItems.sort((a, b) => a[0] - b[0]);

  const dispatchTree = buildBst(dispatchItems, v.op2, trapFnV);

  const lua = (
    `${prologue}` +
    `${bufInit}` +
    `${fmtTblDecl}` +
    `local function ${trapFnV}() print(${_hiddenStrLit('Melodie caught an illegal opcode modification :3', rng)}) error('',0) end ` +
    `local ${v.data_v}=${dexpr} ` +
    `local function ${v.u16_v}(${v.d},${v.i}) return ${v.d}[${v.i}]+(${v.d}[${v.i}+1]*256) end ` +
    `local function ${v.u16s_v}(${v.d},${v.i}) local ${v.v}=${v.d}[${v.i}]+(${v.d}[${v.i}+1]*256) if ${v.v}>=32768 then ${v.v}=${v.v}-65536 end return ${v.v} end ` +
    `local function ${v.uv_v}(${v.d},${v.i}) ` +
    `local ${v.res}=0 local ${v.st}=0 ` +
    `while true do ` +
    `local ${v.x}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `${v.res}=${v.res}+${lshiftE(bandE(v.x, 127), v.st)} ` +
    `if ${bandE(v.x, 128)}==0 then break end ` +
    `${v.st}=${v.st}+7 ` +
    `end ` +
    `return ${v.res},${v.i} end ` +
    `local ${v.p_strpool} ` +
    `local ${v.p_bodystart} ` +
    `do ` +
    `local ${v.p_poolseed}=${v.data_v}[1] ` +
    `local ${v.p_poollen},${v.p_poolst}=${v.uv_v}(${v.data_v},2) ` +
    `local ${v.p_poolraw}={} ` +
    `local ${v.p_pst}=${v.p_poolseed} local ${v.p_ppv}=${v.p_poolseed} ` +
    `for ${v.j}=0,${v.p_poollen}-1 do ` +
    `local ${v.p_ns}=(${v.p_pst}*1103515245+12345)%256 ` +
    `local ${v.p_mk}=${bxorE(v.p_ns, `(${v.p_ppv}*31)%256`)}%256 ` +
    `${v.p_poolraw}[${v.j}+1]=${bxorE(`${v.data_v}[${v.p_poolst}+${v.j}]`, v.p_mk)}%256 ` +
    `${v.p_pst}=${v.p_ns} ${v.p_ppv}=${v.p_mk} ` +
    `end ` +
    `local ${v.p_poolidx}=1 ` +
    `local ${v.p_poolcount} ${v.p_poolcount},${v.p_poolidx}=${v.uv_v}(${v.p_poolraw},${v.p_poolidx}) ` +
    `${v.p_strpool}={} ` +
    `for ${v.j}=1,${v.p_poolcount} do ` +
    `local ${v.p_poolslen},${v.ni}=${v.uv_v}(${v.p_poolraw},${v.p_poolidx}) ` +
    `${v.p_poolidx}=${v.ni} ` +
    `local ${v.p_poolstr}={} ` +
    `for ${v.k}=0,${v.p_poolslen}-1 do ${v.p_poolstr}[${v.k}+1]=string.char(${v.p_poolraw}[${v.p_poolidx}+${v.k}]) end ` +
    `${v.p_poolidx}=${v.p_poolidx}+${v.p_poolslen} ` +
    `${v.p_strpool}[${v.j}]=table.concat(${v.p_poolstr}) ` +
    `end ` +
    `${v.p_bodystart}=${v.p_poolst}+${v.p_poollen} ` +
    `end ` +
    `local function ${v.euv_v}(${v.d},${v.i}) ` +
    `local ${v.p_eseed}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.p_estate}=${v.p_eseed} local ${v.p_eprev}=${v.p_eseed} ` +
    `local ${v.p_eres}=0 local ${v.p_esh}=0 ` +
    `while true do ` +
    `local ${v.p_eraw}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.p_enewstate}=(${v.p_estate}*1103515245+12345)%256 ` +
    `local ${v.p_emask}=${bxorE(v.p_enewstate, `(${v.p_eprev}*31)%256`)}%256 ` +
    `local ${v.p_eb}=${bxorE(v.p_eraw, v.p_emask)}%256 ` +
    `${v.p_estate}=${v.p_enewstate} ${v.p_eprev}=${v.p_emask} ` +
    `${v.p_eres}=${v.p_eres}+${lshiftE(bandE(v.p_eb, 127), v.p_esh)} ` +
    `if ${bandE(v.p_eb, 128)}==0 then break end ` +
    `${v.p_esh}=${v.p_esh}+7 ` +
    `end ` +
    `return ${v.p_eres},${v.i} end ` +
    `local function ${v.ldc_v}(${v.d},${v.i}) ` +
    `local ${v.t}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `if ${v.t}==0 then return nil,${v.i} ` +
    `elseif ${v.t}==1 then return ${v.d}[${v.i}]==1,${v.i}+1 ` +
    `elseif ${v.t}==2 then ` +
    `${f64Body}` +
    `end ` +
    `if ${v.t}==5 then ` +
    `local ${v.smv}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `if ${v.smv}>=128 then ${v.smv}=${v.smv}-256 end ` +
    `return ${v.smv},${v.i} ` +
    `end ` +
    `if ${v.t}==8 then ` +
    `local ${v.p_zz},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `if ${v.p_zz}%2==0 then return ${idivE(v.p_zz, '2')},${v.i} else return -(${idivE(`(${v.p_zz}+1)`, '2')}),${v.i} end ` +
    `end ` +
    `if ${v.t}==7 then ` +
    `local ${v.p_strref},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `return ${v.p_strpool}[${v.p_strref}+1],${v.i} ` +
    `end ` +
    `if ${v.t}==6 then ` +
    `${f32Body}` +
    `end ` +
    `local ${v.ln},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `local ${v.s}={} for ${v.j}=0,${v.ln}-1 do ${v.s}[${v.j}+1]=string.char(${v.d}[${v.i}+${v.j}]) end ` +
    `return table.concat(${v.s}),${v.i}+${v.ln} end ` +
    `local function ${v.dec_v}(${v.d},${v.i},${v.ln},${v.p_rst},${v.p_rpv}) ` +
    `local ${v.p_out}={} ` +
    `for ${v.j}=0,${v.ln}-1 do ` +
    `local ${v.raw}=${v.d}[${v.i}+${v.j}] ` +
    `local ${v.newstate}=(${v.p_rst}*1103515245+12345)%256 ` +
    `local ${v.mask}=${bxorE(v.newstate, `(${v.p_rpv}*31)%256`)}%256 ` +
    `local ${v.p_rv}=${bxorE(v.raw, v.mask)}%256 ` +
    `${v.p_out}[${v.j}+1]=${v.p_rv} ` +
    `${v.p_rst}=${v.newstate} ${v.p_rpv}=${v.p_rv} ` +
    `end ` +
    `return ${v.p_out},${v.p_rst},${v.p_rpv} end ` +
    `local function ${v.chk_v}(${v.op},${v.a},${v.b},${v.cc}) ` +
    `local ${v.a}=${v.a} or 0 local ${v.b}=${v.b} or 0 local ${v.cc}=${v.cc} or 0 ` +
    `local ${v.n}=((${v.op}*${chkCOp})+(${v.a}*${chkCA})+(${v.b}*${chkCB})+(${v.cc}*${chkCCc})+${chkCAdd})%${chkMod} ` +
    (keyExpr
      ? `return ${bxorE(v.n, `(${keyExpr}[(${bandE(v.op, 7)})+1])%2147483648`)} `
      : `return ${v.n} `) +
    `end ` +
    `local function ${v.ldi_v}(${v.d},${v.i},${v.op}) ` +
    `local ${v.a},${v.b},${v.cc}=nil,nil,nil ` +
    `local ${v.o}=${v.op} ` +
    `${ldiCases()} ` +
    `return {${v.op},${v.a},${v.b},${v.cc},${v.chk_v}(${v.op},${v.a},${v.b},${v.cc})},${v.i} end ` +
    `local function ${v.ldp_v}(${v.d},${v.i}) ` +
    `local ${v.isvararg}=${v.d}[${v.i}]==1 local ${v.params}=${v.d}[${v.i}+1] ${v.i}=${v.i}+2 ` +
    `local ${v.nupvals} ${v.nupvals},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `local ${v.updescs}={} ` +
    `for ${v.loopu}=1,${v.nupvals} do ` +
    `local ${v.kind}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.idx} ${v.idx},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `${v.updescs}[#${v.updescs}+1]={kind=${v.kind},idx=${v.idx}} ` +
    `end ` +
    `local ${v.nprotos} ${v.nprotos},${v.i}=${v.euv_v}(${v.d},${v.i}) ` +
    `local ${v.p_protos}={} ` +
    `for ${v.loopp}=1,${v.nprotos} do ` +
    `local ${v.sz} ${v.sz},${v.i}=${v.euv_v}(${v.d},${v.i}) ` +
    `local ${v.p},${v.ni}=${v.ldp_v}(${v.d},${v.i}) ${v.i}=${v.ni} ` +
    `${v.p_protos}[#${v.p_protos}+1]=${v.p} ` +
    `end ` +
    `local ${v.nconsts} ${v.nconsts},${v.i}=${v.euv_v}(${v.d},${v.i}) ` +
    `local ${v.pseed}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.cblen} ${v.cblen},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `local ${v.cbb}={} ` +
    `local ${v.rstate}=${v.pseed} local ${v.rprev}=${v.pseed} ` +
    `for ${v.ci}=1,${v.cblen} do ` +
    `local ${v.newstate}=(${v.rstate}*1103515245+12345)%256 ` +
    `local ${v.mask}=${bxorE(v.newstate, `(${v.rprev}*31)%256`)}%256 ` +
    `local ${v.rawc}=${bxorE(`${v.d}[${v.i}+${v.ci}-1]`, v.mask)}%256 ` +
    `${v.cbb}[${v.ci}]=${v.rawc} ` +
    `${v.rstate}=${v.newstate} ${v.rprev}=${v.mask} ` +
    `end ` +
    `${v.i}=${v.i}+${v.cblen} ` +
    `local ${v.cbi}=1 ` +
    `local ${v.c_raw_v}={} ` +
    `for ${v.ci}=1,${v.nconsts} do local ${v.cv},${v.ni}=${v.ldc_v}(${v.cbb},${v.cbi}) ${v.c_raw_v}[${v.ci}]=${v.cv} ${v.cbi}=${v.ni} end ` +
    `local ${v.p_consts}=setmetatable({},{__index=${v.c_raw_v},__newindex=function() error(${_hiddenStrLit('Melodie: constant pool is protected and read-only', rng)},0) end,__tostring=function() return ${_hiddenStrLit('Melodie: encrypted constant container', rng)} end,__metatable=false}) ` +
    `local ${v.nins} ${v.nins},${v.i}=${v.euv_v}(${v.d},${v.i}) ` +
    `local ${v.p_trapidx} ${v.p_trapidx},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `local ${v.pseed2}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.p_fdictmarker}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.p_marker}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.p_dmarker}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.p_opslen} ${v.p_opslen},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `local ${v.p_opsbytes},${v.p_rst},${v.p_rpv}=${v.dec_v}(${v.d},${v.i},${v.p_opslen},${v.pseed2},${v.pseed2}) ` +
    `${v.i}=${v.i}+${v.p_opslen} ` +
    `local ${v.p_dictlen} ${v.p_dictlen},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `local ${v.p_dictbytes},${v.p_rst},${v.p_rpv}=${v.dec_v}(${v.d},${v.i},${v.p_dictlen},${v.p_rst},${v.p_rpv}) ` +
    `${v.i}=${v.i}+${v.p_dictlen} ` +
    `local ${v.p_fielddictlen} ${v.p_fielddictlen},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `local ${v.p_fielddictbytes},${v.p_rst},${v.p_rpv}=${v.dec_v}(${v.d},${v.i},${v.p_fielddictlen},${v.p_rst},${v.p_rpv}) ` +
    `${v.i}=${v.i}+${v.p_fielddictlen} ` +
    `local ${v.p_fieldslen} ${v.p_fieldslen},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `local ${v.p_fieldsbytes},${v.p_rst},${v.p_rpv}=${v.dec_v}(${v.d},${v.i},${v.p_fieldslen},${v.p_rst},${v.p_rpv}) ` +
    `${v.i}=${v.i}+${v.p_fieldslen} ` +
    `local ${v.p_fpos}=1 ` +
    `local ${v.p_fdn} ${v.p_fdn},${v.p_fdfi}=${v.uv_v}(${v.p_fielddictbytes},1) ` +
    `local ${v.p_fielddict}={} ` +
    `for ${v.p_fdk}=1,${v.p_fdn} do ` +
    `local ${v.p_fdop}=${v.p_fielddictbytes}[${v.p_fdfi}] ${v.p_fdfi}=${v.p_fdfi}+1 ` +
    `local ${v.p_fdflen}=${v.p_fielddictbytes}[${v.p_fdfi}] ${v.p_fdfi}=${v.p_fdfi}+1 ` +
    `local ${v.p_fdfields}={} ` +
    `for ${v.j}=1,${v.p_fdflen} do ` +
    `local ${v.v} ${v.v},${v.p_fdfi}=${v.uv_v}(${v.p_fielddictbytes},${v.p_fdfi}) ` +
    `${v.p_fdfields}[${v.j}]=${v.v} ` +
    `end ` +
    `${v.p_fielddict}[${v.p_fdk}]={${v.p_fdop},${v.p_fdfields}[1],${v.p_fdfields}[2],${v.p_fdfields}[3]} ` +
    `end ` +
    `local ${v.p_dn} ${v.p_dn},${v.p_dfi}=${v.uv_v}(${v.p_dictbytes},1) ` +
    `local ${v.p_dictionary}={} ` +
    `for ${v.p_dk}=1,${v.p_dn} do ` +
    `local ${v.p_dplen} ${v.p_dplen},${v.p_dfi}=${v.uv_v}(${v.p_dictbytes},${v.p_dfi}) ` +
    `local ${v.p_dpat}={} ` +
    `for ${v.j}=1,${v.p_dplen} do ${v.p_dpat}[${v.j}]=${v.p_dictbytes}[${v.p_dfi}] ${v.p_dfi}=${v.p_dfi}+1 end ` +
    `${v.p_dictionary}[${v.p_dk}]=${v.p_dpat} ` +
    `end ` +
    `local ${v.p_flatstream}={} ` +
    `${v.p_fi}=1 ` +
    `while ${v.p_fi}<=#${v.p_opsbytes} do ` +
    `local ${v.v}=${v.p_opsbytes}[${v.p_fi}] ` +
    `if ${v.v}==${v.p_dmarker} then ` +
    `local ${v.p_didx}=${v.p_opsbytes}[${v.p_fi}+1] ` +
    `local ${v.p_dpat}=${v.p_dictionary}[${v.p_didx}+1] ` +
    `for ${v.j}=1,#${v.p_dpat} do ${v.p_flatstream}[#${v.p_flatstream}+1]=${v.p_dpat}[${v.j}] end ` +
    `${v.p_fi}=${v.p_fi}+3 ` +
    `else ` +
    `${v.p_flatstream}[#${v.p_flatstream}+1]=${v.v} ` +
    `${v.p_fi}=${v.p_fi}+1 ` +
    `end ` +
    `end ` +
    `local ${v.p_ops}={} ` +
    `${v.p_rlei}=1 ` +
    `while ${v.p_rlei}<=#${v.p_flatstream} do ` +
    `local ${v.v}=${v.p_flatstream}[${v.p_rlei}] ` +
    `if ${v.v}==${v.p_marker} then ` +
    `local ${v.p_rop}=${v.p_flatstream}[${v.p_rlei}+1] ` +
    `local ${v.p_rcount}=${v.p_flatstream}[${v.p_rlei}+2] ` +
    `for ${v.p_rk}=1,${v.p_rcount} do ${v.p_ops}[#${v.p_ops}+1]=${v.p_rop} end ` +
    `${v.p_rlei}=${v.p_rlei}+3 ` +
    `else ` +
    `${v.p_ops}[#${v.p_ops}+1]=${v.v} ` +
    `${v.p_rlei}=${v.p_rlei}+1 ` +
    `end ` +
    `end ` +
    `local ${v.p_logops}={} ` +
    `${v.p_lk}=1 ` +
    `while #${v.p_logops}<${v.nins} and ${v.p_lk}<=#${v.p_ops} do ` +
    `local ${v.v}=${v.p_ops}[${v.p_lk}] ` +
    `if ${v.v}==${v.p_fdictmarker} then ` +
    `local ${v.p_fdidx}=${v.p_ops}[${v.p_lk}+1] ` +
    `local ${v.p_fdent}=${v.p_fielddict}[${v.p_fdidx}+1] ` +
    `${v.p_logops}[#${v.p_logops}+1]={fromdict=true,op=${v.p_fdent}[1],a=${v.p_fdent}[2],b=${v.p_fdent}[3],c=${v.p_fdent}[4]} ` +
    `${v.p_lk}=${v.p_lk}+2 ` +
    `else ` +
    `${v.p_logops}[#${v.p_logops}+1]={fromdict=false,op=${v.v}} ` +
    `${v.p_lk}=${v.p_lk}+1 ` +
    `end ` +
    `end ` +
    `local ${v.ins}={} ` +
    `for ${v.ii}=1,${v.nins} do ` +
    `local ${v.p_lo}=${v.p_logops}[${v.ii}] ` +
    `if ${v.p_lo}.fromdict then ` +
    `${v.ins}[${v.ii}]={${v.p_lo}.op,${v.p_lo}.a,${v.p_lo}.b,${v.p_lo}.c,${v.chk_v}(${v.p_lo}.op,${v.p_lo}.a,${v.p_lo}.b,${v.p_lo}.c)} ` +
    `else ` +
    `local ${v.iv},${v.ni}=${v.ldi_v}(${v.p_fieldsbytes},${v.p_fpos},${v.p_lo}.op) ` +
    `${v.ins}[${v.ii}]=${v.iv} ${v.p_fpos}=${v.ni} ` +
    `end ` +
    `end ` +
    `return {${v.f_va}=${v.isvararg},${v.f_pr}=${v.params},${v.f_up}=${v.updescs},${v.f_pt}=${v.p_protos},${v.f_ct}=${v.p_consts},${v.f_in}=${v.ins},${v.f_trap}=${v.p_trapidx}},${v.i} end ` +
    `local ${v.env}=(getfenv and getfenv(0)) or _ENV or _G or {} ` +
    buildIdchkCode(v) +
    `local function ${v.exec}(${v.proto},${v.ubox},...) ` +
    `local ${v.vr}={} ` +
    `local ${v.rb}={} ` +
    `local ${v.vtop}=0 ` +
    `local ${v.args_v}={...} ` +
    `local ${v.nargs_v}=select('#',...) ` +
    `local ${v.va}={} ` +
    `local ${v.van}=0 ` +
    `if ${v.proto}.${v.f_va} then ` +
    `for ${v.i_v}=${v.proto}.${v.f_pr}+1,${v.nargs_v} do ${v.va}[${v.i_v}-${v.proto}.${v.f_pr}]=${v.args_v}[${v.i_v}] end ` +
    `${v.van}=${v.nargs_v}-${v.proto}.${v.f_pr} if ${v.van}<0 then ${v.van}=0 end ` +
    `end ` +
    `for ${v.i_v}=1,${v.proto}.${v.f_pr} do ${v.vr}[${v.i_v}-1]=${v.args_v}[${v.i_v}] end ` +
    `local ${v.consts}=${v.proto}.${v.f_ct} ` +
    `local ${v.ins}=${v.proto}.${v.f_in} ` +
    `local ${v.protos}=${v.proto}.${v.f_pt} ` +
    `local function ${v.getreg}(${v.regparam}) local ${v.x}=${v.rb}[${v.regparam}] if ${v.x}~=nil then return ${v.x}.v end return ${v.vr}[${v.regparam}] end ` +
    `local function ${v.setreg}(${v.regparam},${v.val}) local ${v.x}=${v.rb}[${v.regparam}] if ${v.x}~=nil then ${v.x}.v=${v.val} else ${v.vr}[${v.regparam}]=${v.val} end end ` +
    `local function ${v.boxreg}(${v.regparam}) ` +
    `local ${v.x}=${v.rb}[${v.regparam}] ` +
    `if ${v.x}==nil then ${v.x}={v=${v.vr}[${v.regparam}]} ${v.rb}[${v.regparam}]=${v.x} end ` +
    `return ${v.x} end ` +
    `local ${v.pc}=1 ` +
    `local ${v.p_ti}=os and type(os.clock)=='function' and os.clock or (type(tick)=='function' and tick) or nil ` +
    `local ${v.p_canary_ok}=${v.p_ti} and ${v.p_ti}() or 0 ` +
    `local ${v.p_exec_canary}=0 ` +
    `while ${v.pc}<=#${v.ins} do ` +
    (detectVar
      ? (
        `if ${detectVar} then ` +
        `local ${v.tj1}=${rng.randint(1000, 9999)} ` +
        `local ${v.tj2}=${v.tj1}+${rng.randint(1000, 9999)} ` +
        `local ${v.tj3}=true ` +
        `while ${v.tj3} do ${v.tj2}=${v.tj2}+1 end ` +
        `end `
      )
      : '') +
    `local ${v.rd}=${v.ins}[${v.pc}] ` +
    `local ${v.op2}=${v.rd}[1] local ${v.a2}=${v.rd}[2] local ${v.b2}=${v.rd}[3] local ${v.c2}=${v.rd}[4] ` +
    `local ${v.p_chk}=${v.rd}[5] ` +
    `if ${v.p_chk}~=nil and ${v.p_chk}~=${v.chk_v}(${v.op2},${v.a2},${v.b2},${v.c2}) then ` +
    `if ${v.proto}.${v.f_trap}~=nil then ` +
    `${v.op2}=${OV('JUMP')} ${v.a2}=${v.proto}.${v.f_trap} ${v.b2}=nil ${v.c2}=nil ` +
    `else ` +
    `${v.op2}=${OV('RETURN_NONE')} ${v.a2}=0 ${v.b2}=nil ${v.c2}=nil ` +
    `end ` +
    `end ` +
    `${v.p_exec_canary}=${v.p_exec_canary}+1 ` +
    `if ${O('CALL')} or ${O('CALL_METHOD')} or ${O('TFOR_CALL')} then ` +
    `${v.p_canary_ok}=${v.p_ti} and ${v.p_ti}() or ${v.p_canary_ok} ` +
    `${v.p_exec_canary}=0 ` +
    `elseif ${v.p_exec_canary}>=${canaryWindow} then ` +
    `local ${v.p_cnow}=${v.p_ti} and ${v.p_ti}() or ${v.p_canary_ok} ` +
    `if ${v.p_ti} and (${v.p_cnow}-${v.p_canary_ok})>${canaryBudget} then ` +
    `if ${v.proto}.${v.f_trap}~=nil then ` +
    `${v.op2}=${OV('JUMP')} ${v.a2}=${v.proto}.${v.f_trap} ${v.b2}=nil ${v.c2}=nil ` +
    `else ` +
    `${v.op2}=${OV('RETURN_NONE')} ${v.a2}=0 ${v.b2}=nil ${v.c2}=nil ` +
    `end ` +
    `end ` +
    `${v.p_canary_ok}=${v.p_cnow} ` +
    `${v.p_exec_canary}=0 ` +
    `end ` +
    `${v.pc}=${v.pc}+1 ` +
    `${dispatchTree}` +
    `end ` +
    `for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end ` +
    `end ` +
    `local ${v.fn_v} ` +
    `do local ${v.i_v},${v.j_v}=${v.ldp_v}(${v.data_v},${v.p_bodystart}) ${v.data_v}=nil ${v.fn_v}=function(...) return ${v.exec}(${v.i_v},{},...) end end ` +
    `return ${v.fn_v}(...) `
  );
  return lua;
}

export function bytecodeToLuaMltnOnly(bytecode, rng, genNameFn, opmap = null, dataExpr = null, detectVar = null, target = 'luau') {
  const N = genNameFn;
  const prims = _getVmDialectPrims(target, N);
  const { prologue, unpack: unpackV, pack: packV, band: bandE, bor: borE, bxor: bxorE, bnot: bnotE, lshift: lshiftE, rshift: rshiftE, idiv: idivE } = prims;
  const v = allocVmNames(N, detectVar);
  const om = opmap !== null ? opmap : _DEFAULT_OPMAP;
  const O = (name) => om[name].map((val) => `${v.op2}==${val}`).join(' or ');

  const AB2 = `${v.a},${v.i}=${v.uv_v}(${v.d},${v.i}) ${v.b},${v.i}=${v.uv_v}(${v.d},${v.i}) `;
  const AB2C = `${v.a},${v.i}=${v.uv_v}(${v.d},${v.i}) ${v.b},${v.i}=${v.uv_v}(${v.d},${v.i}) ${v.cc},${v.i}=${v.uv_v}(${v.d},${v.i}) `;
  const A2 = `${v.a},${v.i}=${v.uv_v}(${v.d},${v.i}) `;

  const ldiCases = () => {
    const groupsAb2 = [
      ['LOAD_CONST', 'LOAD_VAR', 'SET_VAR', 'LOAD_GLOBAL', 'SET_GLOBAL', 'CLOSURE'],
      ['LOAD_UPVAL', 'SET_UPVAL'],
      ['RETURN', 'VARARG'],
      ['JUMP_FALSE', 'JUMP_TRUE', 'JUMP_FALSE_NK', 'JUMP_TRUE_NK'],
      ['UNM', 'LEN', 'NOT', 'BNOT'],
      ['FOR_PREP', 'FOR_LOOP', 'TFOR_LOOP'],
      ['DUP', 'MOVE'],
    ];
    const groupsAb2c = [
      ['GET_TABLE', 'SET_TABLE', 'SET_LIST'],
      ['SET_LIST_MULTI'],
      ['GET_FIELD', 'SET_FIELD'],
      ['ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'POW', 'CONCAT', 'IDIV', 'AND', 'OR', 'BAND', 'BOR', 'BXOR', 'SHL', 'SHR'],
      ['EQ', 'NE', 'LT', 'LE', 'GT', 'GE'],
      ['CALL', 'CALL_METHOD'],
      ['TFOR_CALL'],
    ];
    const groupsA2 = [['NEW_TABLE'], ['RETURN_NONE'], ['POP'], ['JUMP'], ['JUMP_REG'], ['CLOSE_UPVAL']];
    const lines = [];
    let first = true;
    for (const grp of groupsAb2) {
      const cond = grp.flatMap((n) => om[n]).map((val) => `${v.o}==${val}`).join(' or ');
      lines.push(`${first ? 'if' : 'elseif'} ${cond} then ${AB2}`);
      first = false;
    }
    for (const grp of groupsAb2c) {
      const cond = grp.flatMap((n) => om[n]).map((val) => `${v.o}==${val}`).join(' or ');
      lines.push(`elseif ${cond} then ${AB2C}`);
    }
    for (const grp of groupsA2) {
      const cond = grp.flatMap((n) => om[n]).map((val) => `${v.o}==${val}`).join(' or ');
      lines.push(`elseif ${cond} then ${A2}`);
    }
    lines.push('end');
    return lines.join(' ');
  };

  const dexpr = dataExpr !== null ? dataExpr : '{}';
  const { bufInit, f64Body, f32Body } = buildFloatBodies(target, genNameFn, v);

  const lua = (
    `${prologue}` +
    `${bufInit}` +
    `local ${v.data_v}=${dexpr} ` +
    `local function ${v.u16_v}(${v.d},${v.i}) return ${v.d}[${v.i}]+(${v.d}[${v.i}+1]*256) end ` +
    `local function ${v.u16s_v}(${v.d},${v.i}) local ${v.v}=${v.d}[${v.i}]+(${v.d}[${v.i}+1]*256) if ${v.v}>=32768 then ${v.v}=${v.v}-65536 end return ${v.v} end ` +
    `local function ${v.uv_v}(${v.d},${v.i}) ` +
    `local ${v.res}=0 local ${v.st}=0 ` +
    `while true do ` +
    `local ${v.x}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `${v.res}=${v.res}+${lshiftE(bandE(v.x, 127), v.st)} ` +
    `if ${bandE(v.x, 128)}==0 then break end ` +
    `${v.st}=${v.st}+7 ` +
    `end ` +
    `return ${v.res},${v.i} end ` +
    `local ${v.p_strpool} ` +
    `local ${v.p_bodystart} ` +
    `do ` +
    `local ${v.p_poolseed}=${v.data_v}[1] ` +
    `local ${v.p_poollen},${v.p_poolst}=${v.uv_v}(${v.data_v},2) ` +
    `local ${v.p_poolraw}={} ` +
    `local ${v.p_pst}=${v.p_poolseed} local ${v.p_ppv}=${v.p_poolseed} ` +
    `for ${v.j}=0,${v.p_poollen}-1 do ` +
    `local ${v.p_ns}=(${v.p_pst}*1103515245+12345)%256 ` +
    `local ${v.p_mk}=${bxorE(v.p_ns, `(${v.p_ppv}*31)%256`)}%256 ` +
    `${v.p_poolraw}[${v.j}+1]=${bxorE(`${v.data_v}[${v.p_poolst}+${v.j}]`, v.p_mk)}%256 ` +
    `${v.p_pst}=${v.p_ns} ${v.p_ppv}=${v.p_mk} ` +
    `end ` +
    `local ${v.p_poolidx}=1 ` +
    `local ${v.p_poolcount} ${v.p_poolcount},${v.p_poolidx}=${v.uv_v}(${v.p_poolraw},${v.p_poolidx}) ` +
    `${v.p_strpool}={} ` +
    `for ${v.j}=1,${v.p_poolcount} do ` +
    `local ${v.p_poolslen},${v.ni}=${v.uv_v}(${v.p_poolraw},${v.p_poolidx}) ` +
    `${v.p_poolidx}=${v.ni} ` +
    `local ${v.p_poolstr}={} ` +
    `for ${v.k}=0,${v.p_poolslen}-1 do ${v.p_poolstr}[${v.k}+1]=string.char(${v.p_poolraw}[${v.p_poolidx}+${v.k}]) end ` +
    `${v.p_poolidx}=${v.p_poolidx}+${v.p_poolslen} ` +
    `${v.p_strpool}[${v.j}]=table.concat(${v.p_poolstr}) ` +
    `end ` +
    `${v.p_bodystart}=${v.p_poolst}+${v.p_poollen} ` +
    `end ` +
    `local function ${v.euv_v}(${v.d},${v.i}) ` +
    `local ${v.p_eseed}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.p_estate}=${v.p_eseed} local ${v.p_eprev}=${v.p_eseed} ` +
    `local ${v.p_eres}=0 local ${v.p_esh}=0 ` +
    `while true do ` +
    `local ${v.p_eraw}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.p_enewstate}=(${v.p_estate}*1103515245+12345)%256 ` +
    `local ${v.p_emask}=${bxorE(v.p_enewstate, `(${v.p_eprev}*31)%256`)}%256 ` +
    `local ${v.p_eb}=${bxorE(v.p_eraw, v.p_emask)}%256 ` +
    `${v.p_estate}=${v.p_enewstate} ${v.p_eprev}=${v.p_emask} ` +
    `${v.p_eres}=${v.p_eres}+${lshiftE(bandE(v.p_eb, 127), v.p_esh)} ` +
    `if ${bandE(v.p_eb, 128)}==0 then break end ` +
    `${v.p_esh}=${v.p_esh}+7 ` +
    `end ` +
    `return ${v.p_eres},${v.i} end ` +
    `local function ${v.ldc_v}(${v.d},${v.i}) ` +
    `local ${v.t}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `if ${v.t}==0 then return nil,${v.i} ` +
    `elseif ${v.t}==1 then return ${v.d}[${v.i}]==1,${v.i}+1 ` +
    `elseif ${v.t}==2 then ` +
    `${f64Body}` +
    `end ` +
    `if ${v.t}==5 then ` +
    `local ${v.smv}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `if ${v.smv}>=128 then ${v.smv}=${v.smv}-256 end ` +
    `return ${v.smv},${v.i} ` +
    `end ` +
    `if ${v.t}==8 then ` +
    `local ${v.p_zz},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `if ${v.p_zz}%2==0 then return ${idivE(v.p_zz, '2')},${v.i} else return -(${idivE(`(${v.p_zz}+1)`, '2')}),${v.i} end ` +
    `end ` +
    `if ${v.t}==7 then ` +
    `local ${v.p_strref},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `return ${v.p_strpool}[${v.p_strref}+1],${v.i} ` +
    `end ` +
    `if ${v.t}==6 then ` +
    `${f32Body}` +
    `end ` +
    `local ${v.ln},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `local ${v.s}={} for ${v.j}=0,${v.ln}-1 do ${v.s}[${v.j}+1]=string.char(${v.d}[${v.i}+${v.j}]) end ` +
    `return table.concat(${v.s}),${v.i}+${v.ln} end ` +
    `local function ${v.dec_v}(${v.d},${v.i},${v.ln},${v.p_rst},${v.p_rpv}) ` +
    `local ${v.p_out}={} ` +
    `for ${v.j}=0,${v.ln}-1 do ` +
    `local ${v.raw}=${v.d}[${v.i}+${v.j}] ` +
    `local ${v.newstate}=(${v.p_rst}*1103515245+12345)%256 ` +
    `local ${v.mask}=${bxorE(v.newstate, `(${v.p_rpv}*31)%256`)}%256 ` +
    `local ${v.p_rv}=${bxorE(v.raw, v.mask)}%256 ` +
    `${v.p_out}[${v.j}+1]=${v.p_rv} ` +
    `${v.p_rst}=${v.newstate} ${v.p_rpv}=${v.p_rv} ` +
    `end ` +
    `return ${v.p_out},${v.p_rst},${v.p_rpv} end ` +
    `local function ${v.ldi_v}(${v.d},${v.i},${v.op}) ` +
    `local ${v.a},${v.b},${v.cc}=nil,nil,nil ` +
    `local ${v.o}=${v.op} ` +
    `${ldiCases()} ` +
    `return {${v.op},${v.a},${v.b},${v.cc}},${v.i} end ` +
    `local function ${v.ldp_v}(${v.d},${v.i}) ` +
    `local ${v.isvararg}=${v.d}[${v.i}]==1 local ${v.params}=${v.d}[${v.i}+1] ${v.i}=${v.i}+2 ` +
    `local ${v.nupvals} ${v.nupvals},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `local ${v.updescs}={} ` +
    `for ${v.loopu}=1,${v.nupvals} do ` +
    `local ${v.kind}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.idx} ${v.idx},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `${v.updescs}[#${v.updescs}+1]={kind=${v.kind},idx=${v.idx}} ` +
    `end ` +
    `local ${v.nprotos} ${v.nprotos},${v.i}=${v.euv_v}(${v.d},${v.i}) ` +
    `local ${v.p_protos}={} ` +
    `for ${v.loopp}=1,${v.nprotos} do ` +
    `local ${v.sz} ${v.sz},${v.i}=${v.euv_v}(${v.d},${v.i}) ` +
    `local ${v.p},${v.ni}=${v.ldp_v}(${v.d},${v.i}) ${v.i}=${v.ni} ` +
    `${v.p_protos}[#${v.p_protos}+1]=${v.p} ` +
    `end ` +
    `local ${v.nconsts} ${v.nconsts},${v.i}=${v.euv_v}(${v.d},${v.i}) ` +
    `local ${v.pseed}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.cblen} ${v.cblen},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `local ${v.cbb}={} ` +
    `local ${v.rstate}=${v.pseed} local ${v.rprev}=${v.pseed} ` +
    `for ${v.ci}=1,${v.cblen} do ` +
    `local ${v.newstate}=(${v.rstate}*1103515245+12345)%256 ` +
    `local ${v.mask}=${bxorE(v.newstate, `(${v.rprev}*31)%256`)}%256 ` +
    `local ${v.rawc}=${bxorE(`${v.d}[${v.i}+${v.ci}-1]`, v.mask)}%256 ` +
    `${v.cbb}[${v.ci}]=${v.rawc} ` +
    `${v.rstate}=${v.newstate} ${v.rprev}=${v.mask} ` +
    `end ` +
    `${v.i}=${v.i}+${v.cblen} ` +
    `local ${v.cbi}=1 ` +
    `local ${v.c_raw_v}={} ` +
    `for ${v.ci}=1,${v.nconsts} do local ${v.cv},${v.ni}=${v.ldc_v}(${v.cbb},${v.cbi}) ${v.c_raw_v}[${v.ci}]=${v.cv} ${v.cbi}=${v.ni} end ` +
    `local ${v.p_consts}=setmetatable({},{__index=${v.c_raw_v},__newindex=function() error(${_hiddenStrLit('Melodie: constant pool is protected and read-only', rng)},0) end,__tostring=function() return ${_hiddenStrLit('Melodie: encrypted constant container', rng)} end,__metatable=false}) ` +
    `local ${v.nins} ${v.nins},${v.i}=${v.euv_v}(${v.d},${v.i}) ` +
    `local ${v.pseed2}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.p_marker}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.p_dmarker}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.p_opslen} ${v.p_opslen},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `local ${v.p_opsbytes},${v.p_rst},${v.p_rpv}=${v.dec_v}(${v.d},${v.i},${v.p_opslen},${v.pseed2},${v.pseed2}) ` +
    `${v.i}=${v.i}+${v.p_opslen} ` +
    `local ${v.p_dictlen} ${v.p_dictlen},${v.i}=${v.uv_v}(${v.d},${v.i}) ` +
    `local ${v.p_dictbytes},${v.p_rst},${v.p_rpv}=${v.dec_v}(${v.d},${v.i},${v.p_dictlen},${v.p_rst},${v.p_rpv}) ` +
    `${v.i}=${v.i}+${v.p_dictlen} ` +
    `local ${v.p_dn} ${v.p_dn},${v.p_dfi}=${v.uv_v}(${v.p_dictbytes},1) ` +
    `local ${v.p_dictionary}={} ` +
    `for ${v.p_dk}=1,${v.p_dn} do ` +
    `local ${v.p_dplen} ${v.p_dplen},${v.p_dfi}=${v.uv_v}(${v.p_dictbytes},${v.p_dfi}) ` +
    `local ${v.p_dpat}={} ` +
    `for ${v.j}=1,${v.p_dplen} do ${v.p_dpat}[${v.j}]=${v.p_dictbytes}[${v.p_dfi}] ${v.p_dfi}=${v.p_dfi}+1 end ` +
    `${v.p_dictionary}[${v.p_dk}]=${v.p_dpat} ` +
    `end ` +
    `local ${v.p_flatstream}={} ` +
    `${v.p_fi}=1 ` +
    `while ${v.p_fi}<=#${v.p_opsbytes} do ` +
    `local ${v.v}=${v.p_opsbytes}[${v.p_fi}] ` +
    `if ${v.v}==${v.p_dmarker} then ` +
    `local ${v.p_didx}=${v.p_opsbytes}[${v.p_fi}+1] ` +
    `local ${v.p_dpat}=${v.p_dictionary}[${v.p_didx}+1] ` +
    `for ${v.j}=1,#${v.p_dpat} do ${v.p_flatstream}[#${v.p_flatstream}+1]=${v.p_dpat}[${v.j}] end ` +
    `${v.p_fi}=${v.p_fi}+3 ` +
    `else ` +
    `${v.p_flatstream}[#${v.p_flatstream}+1]=${v.v} ` +
    `${v.p_fi}=${v.p_fi}+1 ` +
    `end ` +
    `end ` +
    `local ${v.p_ops}={} ` +
    `${v.p_rlei}=1 ` +
    `while #${v.p_ops}<${v.nins} and ${v.p_rlei}<=#${v.p_flatstream} do ` +
    `local ${v.v}=${v.p_flatstream}[${v.p_rlei}] ` +
    `if ${v.v}==${v.p_marker} then ` +
    `local ${v.p_rop}=${v.p_flatstream}[${v.p_rlei}+1] ` +
    `local ${v.p_rcount}=${v.p_flatstream}[${v.p_rlei}+2] ` +
    `for ${v.p_rk}=1,${v.p_rcount} do if #${v.p_ops}>=${v.nins} then break end ${v.p_ops}[#${v.p_ops}+1]=${v.p_rop} end ` +
    `${v.p_rlei}=${v.p_rlei}+3 ` +
    `else ` +
    `${v.p_ops}[#${v.p_ops}+1]=${v.v} ` +
    `${v.p_rlei}=${v.p_rlei}+1 ` +
    `end ` +
    `end ` +
    `local ${v.ins}={} ` +
    `for ${v.ii}=1,${v.nins} do ` +
    `local ${v.iv},${v.ni}=${v.ldi_v}(${v.d},${v.i},${v.p_ops}[${v.ii}]) ` +
    `${v.ins}[${v.ii}]=${v.iv} ${v.i}=${v.ni} ` +
    `end ` +
    `return {is_vararg=${v.isvararg},params=${v.params},updescs=${v.updescs},protos=${v.p_protos},consts=${v.p_consts},ins=${v.ins}},${v.i} end ` +
    `local ${v.env}=(getfenv and getfenv(0)) or _ENV or _G or {} ` +
    buildIdchkCode(v) +
    `local function ${v.exec}(${v.proto},${v.ubox},...) ` +
    `local ${v.vr}={} ` +
    `local ${v.rb}={} ` +
    `local ${v.vtop}=0 ` +
    `local ${v.args_v}={...} ` +
    `local ${v.nargs_v}=select('#',...) ` +
    `local ${v.va}={} ` +
    `local ${v.van}=0 ` +
    `if ${v.proto}.${v.f_va} then ` +
    `for ${v.i_v}=${v.proto}.${v.f_pr}+1,${v.nargs_v} do ${v.va}[${v.i_v}-${v.proto}.${v.f_pr}]=${v.args_v}[${v.i_v}] end ` +
    `${v.van}=${v.nargs_v}-${v.proto}.${v.f_pr} if ${v.van}<0 then ${v.van}=0 end ` +
    `end ` +
    `for ${v.i_v}=1,${v.proto}.${v.f_pr} do ${v.vr}[${v.i_v}-1]=${v.args_v}[${v.i_v}] end ` +
    `local ${v.consts}=${v.proto}.${v.f_ct} ` +
    `local ${v.ins}=${v.proto}.${v.f_in} ` +
    `local ${v.protos}=${v.proto}.${v.f_pt} ` +
    `local function ${v.getreg}(${v.regparam}) local ${v.x}=${v.rb}[${v.regparam}] if ${v.x}~=nil then return ${v.x}.v end return ${v.vr}[${v.regparam}] end ` +
    `local function ${v.setreg}(${v.regparam},${v.val}) local ${v.x}=${v.rb}[${v.regparam}] if ${v.x}~=nil then ${v.x}.v=${v.val} else ${v.vr}[${v.regparam}]=${v.val} end end ` +
    `local function ${v.boxreg}(${v.regparam}) ` +
    `local ${v.x}=${v.rb}[${v.regparam}] ` +
    `if ${v.x}==nil then ${v.x}={v=${v.vr}[${v.regparam}]} ${v.rb}[${v.regparam}]=${v.x} end ` +
    `return ${v.x} end ` +
    `local ${v.pc}=1 ` +
    `while ${v.pc}<=#${v.ins} do ` +
    (detectVar
      ? (
        `if ${detectVar} then ` +
        `local ${v.tj1}=${rng.randint(1000, 9999)} ` +
        `local ${v.tj2}=${v.tj1}+${rng.randint(1000, 9999)} ` +
        `local ${v.tj3}=true ` +
        `while ${v.tj3} do ${v.tj2}=${v.tj2}+1 end ` +
        `end `
      )
      : '') +
    `local ${v.rd}=${v.ins}[${v.pc}] ` +
    `local ${v.op2}=${v.rd}[1] local ${v.a2}=${v.rd}[2] local ${v.b2}=${v.rd}[3] local ${v.c2}=${v.rd}[4] ` +
    `${v.pc}=${v.pc}+1 ` +
    `if ${O('LOAD_CONST')} then ${v.setreg}(${v.a2},${v.consts}[${v.b2}+1]) ` +
    `elseif ${O('LOAD_VAR')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})) ` +
    `elseif ${O('SET_VAR')} then ${v.setreg}(${v.b2},${v.getreg}(${v.a2})) ` +
    `elseif ${O('LOAD_GLOBAL')} then ${v.setreg}(${v.a2},${v.env}[${v.consts}[${v.b2}+1]]) ` +
    `elseif ${O('SET_GLOBAL')} then ${v.env}[${v.consts}[${v.a2}+1]]=${v.getreg}(${v.b2}) ` +
    `elseif ${O('LOAD_UPVAL')} then ` +
    `local ${v.x}=${v.ubox}[${v.b2}] ` +
    `if ${v.x} then ${v.setreg}(${v.a2},${v.x}.v) else ${v.setreg}(${v.a2},nil) end ` +
    `elseif ${O('SET_UPVAL')} then ` +
    `local ${v.x}=${v.ubox}[${v.a2}] ` +
    `if ${v.x} then ${v.x}.v=${v.getreg}(${v.b2}) end ` +
    `elseif ${O('GET_TABLE')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})[${v.getreg}(${v.c2})]) ` +
    `elseif ${O('SET_TABLE')} then ${v.getreg}(${v.a2})[${v.getreg}(${v.b2})]=${v.getreg}(${v.c2}) ` +
    `elseif ${O('NEW_TABLE')} then ${v.setreg}(${v.a2},{}) ` +
    `elseif ${O('SET_LIST')} then ${v.getreg}(${v.a2})[${v.consts}[${v.b2}+1]]=${v.getreg}(${v.c2}) ` +
    `elseif ${O('SET_LIST_MULTI')} then ` +
    `local ${v.jj}=${v.b2} local ${v.kk}=${v.consts}[${v.c2}+1] ` +
    `local ${v.t}=${v.getreg}(${v.a2}) ` +
    `while ${v.jj}<${v.vtop} do ${v.t}[${v.kk}]=${v.getreg}(${v.jj}) ${v.kk}=${v.kk}+1 ${v.jj}=${v.jj}+1 end ` +
    `elseif ${O('GET_FIELD')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})[${v.consts}[${v.c2}+1]]) ` +
    `elseif ${O('SET_FIELD')} then ${v.getreg}(${v.a2})[${v.consts}[${v.b2}+1]]=${v.getreg}(${v.c2}) ` +
    `elseif ${O('ADD')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})+${v.getreg}(${v.c2})) ` +
    `elseif ${O('SUB')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})-${v.getreg}(${v.c2})) ` +
    `elseif ${O('MUL')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})*${v.getreg}(${v.c2})) ` +
    `elseif ${O('DIV')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})/${v.getreg}(${v.c2})) ` +
    `elseif ${O('MOD')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})%${v.getreg}(${v.c2})) ` +
    `elseif ${O('POW')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})^${v.getreg}(${v.c2})) ` +
    `elseif ${O('CONCAT')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})..${v.getreg}(${v.c2})) ` +
    `elseif ${O('IDIV')} then ${v.setreg}(${v.a2},${idivE(`${v.getreg}(${v.b2})`, `${v.getreg}(${v.c2})`)}) ` +
    `elseif ${O('BAND')} then ${v.setreg}(${v.a2},${bandE(`${v.getreg}(${v.b2})`, `${v.getreg}(${v.c2})`)}) ` +
    `elseif ${O('BOR')} then ${v.setreg}(${v.a2},${borE(`${v.getreg}(${v.b2})`, `${v.getreg}(${v.c2})`)}) ` +
    `elseif ${O('BXOR')} then ${v.setreg}(${v.a2},${bxorE(`${v.getreg}(${v.b2})`, `${v.getreg}(${v.c2})`)}) ` +
    `elseif ${O('BNOT')} then ${v.setreg}(${v.a2},${bnotE(`${v.getreg}(${v.b2})`)}) ` +
    `elseif ${O('SHL')} then ${v.setreg}(${v.a2},${lshiftE(`${v.getreg}(${v.b2})`, `${v.getreg}(${v.c2})`)}) ` +
    `elseif ${O('SHR')} then ${v.setreg}(${v.a2},${rshiftE(`${v.getreg}(${v.b2})`, `${v.getreg}(${v.c2})`)}) ` +
    `elseif ${O('UNM')} then ${v.setreg}(${v.a2},-${v.getreg}(${v.b2})) ` +
    `elseif ${O('LEN')} then ${v.setreg}(${v.a2},#${v.getreg}(${v.b2})) ` +
    `elseif ${O('NOT')} then ${v.setreg}(${v.a2},not ${v.getreg}(${v.b2})) ` +
    `elseif ${O('AND')} then ` +
    `if not ${v.getreg}(${v.b2}) then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})) else ${v.setreg}(${v.a2},${v.getreg}(${v.c2})) end ` +
    `elseif ${O('OR')} then ` +
    `if ${v.getreg}(${v.b2}) then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})) else ${v.setreg}(${v.a2},${v.getreg}(${v.c2})) end ` +
    `elseif ${O('EQ')} then ${v.setreg}(${v.a2},(${v.getreg}(${v.b2})==${v.getreg}(${v.c2}))) ` +
    `elseif ${O('NE')} then ${v.setreg}(${v.a2},(${v.getreg}(${v.b2})~=${v.getreg}(${v.c2}))) ` +
    `elseif ${O('LT')} then ${v.setreg}(${v.a2},(${v.getreg}(${v.b2})<${v.getreg}(${v.c2}))) ` +
    `elseif ${O('LE')} then ${v.setreg}(${v.a2},(${v.getreg}(${v.b2})<=${v.getreg}(${v.c2}))) ` +
    `elseif ${O('GT')} then ${v.setreg}(${v.a2},(${v.getreg}(${v.b2})>${v.getreg}(${v.c2}))) ` +
    `elseif ${O('GE')} then ${v.setreg}(${v.a2},(${v.getreg}(${v.b2})>=${v.getreg}(${v.c2}))) ` +
    `elseif ${O('JUMP')} then ${v.pc}=${v.a2}+1 ` +
    `elseif ${O('JUMP_REG')} then ${v.pc}=(${v.getreg}(${v.a2}) or #${v.ins})+1 ` +
    `elseif ${O('JUMP_FALSE')} then if not ${v.getreg}(${v.a2}) then ${v.pc}=${v.b2}+1 end ` +
    `elseif ${O('JUMP_TRUE')} then if ${v.getreg}(${v.a2}) then ${v.pc}=${v.b2}+1 end ` +
    `elseif ${O('JUMP_FALSE_NK')} then if not ${v.getreg}(${v.a2}) then ${v.pc}=${v.b2}+1 end ` +
    `elseif ${O('JUMP_TRUE_NK')} then if ${v.getreg}(${v.a2}) then ${v.pc}=${v.b2}+1 end ` +
    `elseif ${O('CALL')} then ` +
    `local ${v.fnv}=${v.getreg}(${v.a2}) local ${v.nargs2}=${v.b2} local ${v.nret}=${v.c2} ` +
    `local ${v.callargs}={} local ${v.ncallargs}=0 ` +
    `if ${v.nargs2}==255 then ` +
    `local ${v.jj}=${v.a2}+1 local ${v.kk}=1 while ${v.jj}<${v.vtop} do ${v.callargs}[${v.kk}]=${v.getreg}(${v.jj}) ${v.jj}=${v.jj}+1 ${v.kk}=${v.kk}+1 end ` +
    `${v.ncallargs}=${v.kk}-1 ` +
    `else for ${v.jj}=1,${v.nargs2} do ${v.callargs}[${v.jj}]=${v.getreg}(${v.a2}+${v.jj}) end ${v.ncallargs}=${v.nargs2} end ` +
    `if type(${v.fnv})=='function' then ` +
    `if ${v.idchk}(${v.fnv}) then ${v.detectTaint}for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end return end ` +
    `local ${v.res}=${packV}(${v.fnv}(${unpackV}(${v.callargs},1,${v.ncallargs}))) ` +
    `if ${v.nret}==255 then ` +
    `for ${v.jj}=1,${v.res}.n do ${v.setreg}(${v.a2}+${v.jj}-1,${v.res}[${v.jj}]) end ` +
    `${v.setreg}(${v.a2}+${v.res}.n,nil) ` +
    `${v.vtop}=${v.a2}+${v.res}.n ` +
    `elseif ${v.nret}>0 then ${v.setreg}(${v.a2},${v.res}[1]) end ` +
    `else error('attempt to call a '..type(${v.fnv})..' value',0) end ` +
    `elseif ${O('CALL_METHOD')} then ` +
    `local ${v.objv}=${v.getreg}(${v.a2}) local ${v.mkey}=${v.consts}[${v.b2}+1] ` +
    `local ${v.rawc}=${v.c2} local ${v.multi}=false ` +
    `if ${v.rawc}>=256 then ${v.multi}=true ${v.rawc}=${v.rawc}-256 end ` +
    `local ${v.nargs2}=${v.rawc} ` +
    `local ${v.mfn}=${v.objv}[${v.mkey}] ` +
    `local ${v.callargs}={${v.objv}} local ${v.ncallargs}=1 ` +
    `if ${v.nargs2}==255 then ` +
    `local ${v.jj}=${v.a2}+1 local ${v.kk}=2 while ${v.jj}<${v.vtop} do ${v.callargs}[${v.kk}]=${v.getreg}(${v.jj}) ${v.jj}=${v.jj}+1 ${v.kk}=${v.kk}+1 end ` +
    `${v.ncallargs}=${v.kk}-1 ` +
    `else for ${v.jj}=1,${v.nargs2} do ${v.callargs}[${v.jj}+1]=${v.getreg}(${v.a2}+${v.jj}) end ${v.ncallargs}=1+${v.nargs2} end ` +
    `if type(${v.mfn})=='function' then ` +
    `if ${v.idchk}(${v.mfn}) then ${v.detectTaint}for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end return end ` +
    `local ${v.res}=${packV}(${v.mfn}(${unpackV}(${v.callargs},1,${v.ncallargs}))) ` +
    `if ${v.multi} then ` +
    `for ${v.jj}=1,${v.res}.n do ${v.setreg}(${v.a2}+${v.jj}-1,${v.res}[${v.jj}]) end ` +
    `${v.setreg}(${v.a2}+${v.res}.n,nil) ` +
    `${v.vtop}=${v.a2}+${v.res}.n ` +
    `elseif ${v.res}.n>=1 then ${v.setreg}(${v.a2},${v.res}[1]) end ` +
    `else error('attempt to call a '..type(${v.mfn})..' value',0) end ` +
    `elseif ${O('RETURN')} then ` +
    `local ${v.rbb}=${v.a2} local ${v.nret}=${v.b2} ` +
    `if ${v.nret}==1 then local ${v.res}=${v.getreg}(${v.rbb}) for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end return ${v.res} ` +
    `elseif ${v.nret}==0 then for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end return ` +
    `elseif ${v.nret}==255 then ` +
    `local ${v.res}={} local ${v.jj}=0 ` +
    `while ${v.rbb}+${v.jj}<${v.vtop} do ${v.res}[${v.jj}+1]=${v.getreg}(${v.rbb}+${v.jj}) ${v.jj}=${v.jj}+1 end ` +
    `for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end ` +
    `return ${unpackV}(${v.res}) ` +
    `else local ${v.res}={} for ${v.jj}=0,${v.nret}-1 do ${v.res}[${v.jj}+1]=${v.getreg}(${v.rbb}+${v.jj}) end ` +
    `for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end ` +
    `return ${unpackV}(${v.res}) end ` +
    `elseif ${O('RETURN_NONE')} then for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end return ` +
    `elseif ${O('VARARG')} then ` +
    `local ${v.nret}=${v.b2} ` +
    `if ${v.nret}==255 then for ${v.jj}=1,${v.van} do ${v.setreg}(${v.a2}+${v.jj}-1,${v.va}[${v.jj}]) end ` +
    `${v.setreg}(${v.a2}+${v.van},nil) ` +
    `${v.vtop}=${v.a2}+${v.van} ` +
    `elseif ${v.nret}==1 then ${v.setreg}(${v.a2},${v.va}[1]) end ` +
    `elseif ${O('CLOSURE')} then ` +
    `local ${v.cp}=${v.protos}[${v.b2}+1] ` +
    `local ${v.childubox}={} ` +
    `for ${v.ii}=1,#${v.cp}.${v.f_up} do ` +
    `local ${v.ud}=${v.cp}.${v.f_up}[${v.ii}] ` +
    `if ${v.ud}.kind==0 then ${v.childubox}[${v.ii}-1]=${v.boxreg}(${v.ud}.idx) ` +
    `else ${v.childubox}[${v.ii}-1]=${v.ubox}[${v.ud}.idx] end ` +
    `end ` +
    `${v.setreg}(${v.a2},function(...) return ${v.exec}(${v.cp},${v.childubox},...) end) ` +
    `elseif ${O('FOR_PREP')} then ` +
    `local ${v.iv}=${v.getreg}(${v.a2}) local ${v.lim}=${v.getreg}(${v.a2}+1) local ${v.st}=${v.getreg}(${v.a2}+2) ` +
    `if not((${v.st}>0 and ${v.iv}<=${v.lim}) or (${v.st}<0 and ${v.iv}>=${v.lim})) then ${v.pc}=${v.b2}+1 ` +
    `else ${v.setreg}(${v.a2}+3,${v.iv}) end ` +
    `elseif ${O('FOR_LOOP')} then ` +
    `local ${v.iv}=${v.getreg}(${v.a2}+3)+${v.getreg}(${v.a2}+2) ` +
    `local ${v.lim}=${v.getreg}(${v.a2}+1) local ${v.st}=${v.getreg}(${v.a2}+2) ` +
    `if (${v.st}>0 and ${v.iv}<=${v.lim}) or (${v.st}<0 and ${v.iv}>=${v.lim}) then ${v.setreg}(${v.a2}+3,${v.iv}) ${v.pc}=${v.b2}+1 end ` +
    `elseif ${O('TFOR_CALL')} then ` +
    `local ${v.itf}=${v.getreg}(${v.a2}) local ${v.stt}=${v.getreg}(${v.a2}+1) local ${v.ctl}=${v.getreg}(${v.a2}+2) ` +
    `if ${v.c2}==1 then local ${v.r1}=${v.itf}(${v.stt},${v.ctl}) ${v.setreg}(${v.a2}+3,${v.r1}) ${v.setreg}(${v.a2}+2,${v.r1}) ` +
    `elseif ${v.c2}==2 then local ${v.r1},${v.r2}=${v.itf}(${v.stt},${v.ctl}) ${v.setreg}(${v.a2}+4,${v.r2}) ${v.setreg}(${v.a2}+3,${v.r1}) ${v.setreg}(${v.a2}+2,${v.r1}) ` +
    `else local ${v.res}=${packV}(${v.itf}(${v.stt},${v.ctl})) ` +
    `for ${v.jj}=1,${v.c2} do ${v.setreg}(${v.a2}+2+${v.jj},${v.res}[${v.jj}]) end ` +
    `${v.setreg}(${v.a2}+2,${v.res}[1]) end ` +
    `elseif ${O('TFOR_LOOP')} then ` +
    `if ${v.getreg}(${v.a2})==nil then ${v.pc}=${v.b2}+1 end ` +
    `elseif ${O('CLOSE_UPVAL')} then ` +
    `local ${v.x}=${v.rb}[${v.a2}] if ${v.x}~=nil then ${v.vr}[${v.a2}]=${v.x}.v ${v.rb}[${v.a2}]=nil end ` +
    `elseif ${O('MOVE')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})) ` +
    `else ` +
    `print(${_hiddenStrLit('Melodie caught an illegal opcode modification :3', rng)}) ` +
    `error('',0) ` +
    `end ` +
    `end ` +
    `for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end ` +
    `end ` +
    `local ${v.fn_v} ` +
    `do local ${v.i_v},${v.j_v}=${v.ldp_v}(${v.data_v},${v.p_bodystart}) ${v.data_v}=nil ${v.fn_v}=function(...) return ${v.exec}(${v.i_v},{},...) end end ` +
    `return ${v.fn_v}(...) `
  );
  return lua;
}

export function bytecodeToLuaLegacy(bytecode, rng, genNameFn, opmap = null, dataExpr = null, detectVar = null, keyExpr = null, target = 'luau') {
  const N = genNameFn;
  const prims = _getVmDialectPrims(target, N);
  const { prologue, unpack: unpackV, pack: packV, band: bandE, bor: borE, bxor: bxorE, bnot: bnotE, lshift: lshiftE, rshift: rshiftE, idiv: idivE } = prims;
  const v = allocVmNames(N, detectVar);
  const om = opmap !== null ? opmap : _DEFAULT_OPMAP;
  const O = (name) => om[name].map((val) => `${v.op2}==${val}`).join(' or ');

  const AB2 = `${v.a}=${v.u16_v}(${v.d},${v.i}) ${v.i}=${v.i}+2 ${v.b}=${v.u16_v}(${v.d},${v.i}) ${v.i}=${v.i}+2 `;
  const AB2C = `${v.a}=${v.u16_v}(${v.d},${v.i}) ${v.i}=${v.i}+2 ${v.b}=${v.u16_v}(${v.d},${v.i}) ${v.i}=${v.i}+2 ${v.cc}=${v.u16_v}(${v.d},${v.i}) ${v.i}=${v.i}+2 `;
  const A2 = `${v.a}=${v.u16_v}(${v.d},${v.i}) ${v.i}=${v.i}+2 `;

  const ldiCases = () => {
    const groupsAb2 = [
      ['LOAD_CONST', 'LOAD_VAR', 'SET_VAR', 'LOAD_GLOBAL', 'SET_GLOBAL', 'CLOSURE'],
      ['LOAD_UPVAL', 'SET_UPVAL'],
      ['RETURN', 'VARARG'],
      ['JUMP_FALSE', 'JUMP_TRUE', 'JUMP_FALSE_NK', 'JUMP_TRUE_NK'],
      ['UNM', 'LEN', 'NOT', 'BNOT'],
      ['FOR_PREP', 'FOR_LOOP', 'TFOR_LOOP'],
      ['DUP', 'MOVE'],
    ];
    const groupsAb2c = [
      ['GET_TABLE', 'SET_TABLE', 'SET_LIST'],
      ['SET_LIST_MULTI'],
      ['GET_FIELD', 'SET_FIELD'],
      ['ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'POW', 'CONCAT', 'IDIV', 'AND', 'OR', 'BAND', 'BOR', 'BXOR', 'SHL', 'SHR'],
      ['EQ', 'NE', 'LT', 'LE', 'GT', 'GE'],
      ['CALL', 'CALL_METHOD'],
      ['TFOR_CALL'],
    ];
    const groupsA2 = [['NEW_TABLE'], ['RETURN_NONE'], ['POP'], ['JUMP'], ['JUMP_REG'], ['CLOSE_UPVAL']];
    const lines = [];
    let first = true;
    for (const grp of groupsAb2) {
      const cond = grp.flatMap((n) => om[n]).map((val) => `${v.o}==${val}`).join(' or ');
      lines.push(`${first ? 'if' : 'elseif'} ${cond} then ${AB2}`);
      first = false;
    }
    for (const grp of groupsAb2c) {
      const cond = grp.flatMap((n) => om[n]).map((val) => `${v.o}==${val}`).join(' or ');
      lines.push(`elseif ${cond} then ${AB2C}`);
    }
    for (const grp of groupsA2) {
      const cond = grp.flatMap((n) => om[n]).map((val) => `${v.o}==${val}`).join(' or ');
      lines.push(`elseif ${cond} then ${A2}`);
    }
    lines.push('end');
    return lines.join(' ');
  };

  const dexpr = dataExpr !== null ? dataExpr : '{}';
  const { bufInit, f64Body, f32Body } = buildFloatBodies(target, genNameFn, v);

  const lua = (
    `${prologue}` +
    `${bufInit}` +
    `local ${v.data_v}=${dexpr} ` +
    `local function ${v.u16_v}(${v.d},${v.i}) return ${v.d}[${v.i}]+(${v.d}[${v.i}+1]*256) end ` +
    `local function ${v.u16s_v}(${v.d},${v.i}) local ${v.v}=${v.d}[${v.i}]+(${v.d}[${v.i}+1]*256) if ${v.v}>=32768 then ${v.v}=${v.v}-65536 end return ${v.v} end ` +
    `local function ${v.uv_v}(${v.d},${v.i}) ` +
    `local ${v.res}=0 local ${v.st}=0 ` +
    `while true do ` +
    `local ${v.x}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `${v.res}=${v.res}+${lshiftE(bandE(v.x, 127), v.st)} ` +
    `if ${bandE(v.x, 128)}==0 then break end ` +
    `${v.st}=${v.st}+7 ` +
    `end ` +
    `return ${v.res},${v.i} end ` +
    `local function ${v.euv_v}(${v.d},${v.i}) ` +
    `local ${v.p_eseed}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.p_estate}=${v.p_eseed} local ${v.p_eprev}=${v.p_eseed} ` +
    `local ${v.p_eres}=0 local ${v.p_esh}=0 ` +
    `while true do ` +
    `local ${v.p_eraw}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.p_enewstate}=(${v.p_estate}*1103515245+12345)%256 ` +
    `local ${v.p_emask}=${bxorE(v.p_enewstate, `(${v.p_eprev}*31)%256`)}%256 ` +
    `local ${v.p_eb}=${bxorE(v.p_eraw, v.p_emask)}%256 ` +
    `${v.p_estate}=${v.p_enewstate} ${v.p_eprev}=${v.p_emask} ` +
    `${v.p_eres}=${v.p_eres}+${lshiftE(bandE(v.p_eb, 127), v.p_esh)} ` +
    `if ${bandE(v.p_eb, 128)}==0 then break end ` +
    `${v.p_esh}=${v.p_esh}+7 ` +
    `end ` +
    `return ${v.p_eres},${v.i} end ` +
    `local function ${v.ldc_v}(${v.d},${v.i}) ` +
    `local ${v.t}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `if ${v.t}==0 then return nil,${v.i} ` +
    `elseif ${v.t}==1 then return ${v.d}[${v.i}]==1,${v.i}+1 ` +
    `elseif ${v.t}==2 then ` +
    `${f64Body}` +
    `end ` +
    `if ${v.t}==5 then ` +
    `local ${v.smv}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `if ${v.smv}>=128 then ${v.smv}=${v.smv}-256 end ` +
    `return ${v.smv},${v.i} ` +
    `end ` +
    `if ${v.t}==8 then ` +
    `local ${v.p_zz}=0 local ${v.p_zsh}=0 ` +
    `while true do ` +
    `local ${v.p_zb}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `${v.p_zz}=${borE(v.p_zz, lshiftE(`(${v.p_zb}%128)`, v.p_zsh))} ` +
    `if ${v.p_zb}<128 then break end ` +
    `${v.p_zsh}=${v.p_zsh}+7 ` +
    `end ` +
    `if ${v.p_zz}%2==0 then return ${idivE(v.p_zz, '2')},${v.i} else return -(${idivE(`(${v.p_zz}+1)`, '2')}),${v.i} end ` +
    `end ` +
    `local ${v.ln}=${v.u16_v}(${v.d},${v.i}) ${v.i}=${v.i}+2 ` +
    `local ${v.s}='' for ${v.j}=0,${v.ln}-1 do ${v.s}=${v.s}..string.char(${v.d}[${v.i}+${v.j}]) end ` +
    `return ${v.s},${v.i}+${v.ln} end ` +
    `local function ${v.dec_v}(${v.d},${v.i},${v.ln},${v.p_rst},${v.p_rpv}) ` +
    `local ${v.p_out}={} ` +
    `for ${v.j}=0,${v.ln}-1 do ` +
    `local ${v.raw}=${v.d}[${v.i}+${v.j}] ` +
    `local ${v.newstate}=(${v.p_rst}*1103515245+12345)%256 ` +
    `local ${v.mask}=${bxorE(v.newstate, `(${v.p_rpv}*31)%256`)}%256 ` +
    `local ${v.p_rv}=${bxorE(v.raw, v.mask)}%256 ` +
    `${v.p_out}[${v.j}+1]=${v.p_rv} ` +
    `${v.p_rst}=${v.newstate} ${v.p_rpv}=${v.p_rv} ` +
    `end ` +
    `return ${v.p_out},${v.p_rst},${v.p_rpv} end ` +
    `local function ${v.ldi_v}(${v.d},${v.i},${v.op}) ` +
    `local ${v.a},${v.b},${v.cc}=nil,nil,nil ` +
    `local ${v.o}=${v.op} ` +
    `${ldiCases()} ` +
    `return {${v.op},${v.a},${v.b},${v.cc}},${v.i} end ` +
    `local function ${v.ldp_v}(${v.d},${v.i}) ` +
    `local ${v.isvararg}=${v.d}[${v.i}]==1 local ${v.params}=${v.d}[${v.i}+1] ${v.i}=${v.i}+2 ` +
    `local ${v.nupvals}=${v.u16_v}(${v.d},${v.i}) ${v.i}=${v.i}+2 ` +
    `local ${v.updescs}={} ` +
    `for ${v.loopu}=1,${v.nupvals} do ` +
    `local ${v.kind}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.idx}=${v.u16_v}(${v.d},${v.i}) ${v.i}=${v.i}+2 ` +
    `${v.updescs}[#${v.updescs}+1]={kind=${v.kind},idx=${v.idx}} ` +
    `end ` +
    `local ${v.nprotos}=${v.u16_v}(${v.d},${v.i}) ${v.i}=${v.i}+2 ` +
    `local ${v.p_protos}={} ` +
    `for ${v.loopp}=1,${v.nprotos} do ` +
    `local ${v.sz}=${v.d}[${v.i}]+(${v.d}[${v.i}+1]*256)+(${v.d}[${v.i}+2]*65536)+(${v.d}[${v.i}+3]*16777216) ${v.i}=${v.i}+4 ` +
    `local ${v.p},${v.ni}=${v.ldp_v}(${v.d},${v.i}) ${v.i}=${v.ni} ` +
    `${v.p_protos}[#${v.p_protos}+1]=${v.p} ` +
    `end ` +
    `local ${v.nconsts}=${v.u16_v}(${v.d},${v.i}) ${v.i}=${v.i}+2 ` +
    `local ${v.c_raw_v}={} ` +
    `for ${v.ci}=1,${v.nconsts} do local ${v.cv},${v.ni}=${v.ldc_v}(${v.d},${v.i}) ${v.c_raw_v}[${v.ci}]=${v.cv} ${v.i}=${v.ni} end ` +
    `local ${v.p_consts}=setmetatable({},{__index=${v.c_raw_v},__newindex=function() error(${_hiddenStrLit('Melodie: constant pool is protected and read-only', rng)},0) end,__tostring=function() return ${_hiddenStrLit('Melodie: encrypted constant container', rng)} end,__metatable=false}) ` +
    `local ${v.nins}=${v.u16_v}(${v.d},${v.i}) ${v.i}=${v.i}+2 ` +
    `local ${v.pseed}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.ins}={} ` +
    `local ${v.rstate}=${v.pseed} local ${v.rprev}=${v.pseed} ` +
    `for ${v.ii}=1,${v.nins} do ` +
    `local ${v.raw}=${v.d}[${v.i}] ${v.i}=${v.i}+1 ` +
    `local ${v.newstate}=(${v.rstate}*1103515245+12345)%256 ` +
    `local ${v.mask}=${bxorE(v.newstate, `(${v.rprev}*31)%256`)}%256 ` +
    `local ${v.op}=${bxorE(v.raw, v.mask)}%256 ` +
    `${v.rstate}=${v.newstate} ${v.rprev}=${v.op} ` +
    `local ${v.iv},${v.ni}=${v.ldi_v}(${v.d},${v.i},${v.op}) ` +
    `${v.ins}[${v.ii}]=${v.iv} ${v.i}=${v.ni} ` +
    `end ` +
    `return {is_vararg=${v.isvararg},params=${v.params},updescs=${v.updescs},protos=${v.p_protos},consts=${v.p_consts},ins=${v.ins}},${v.i} end ` +
    `local ${v.env}=(getfenv and getfenv(0)) or _ENV or _G or {} ` +
    buildIdchkCode(v) +
    `local function ${v.exec}(${v.proto},${v.ubox},...) ` +
    `local ${v.vr}={} ` +
    `local ${v.rb}={} ` +
    `local ${v.vtop}=0 ` +
    `local ${v.args_v}={...} ` +
    `local ${v.nargs_v}=select('#',...) ` +
    `local ${v.va}={} ` +
    `local ${v.van}=0 ` +
    `if ${v.proto}.${v.f_va} then ` +
    `for ${v.i_v}=${v.proto}.${v.f_pr}+1,${v.nargs_v} do ${v.va}[${v.i_v}-${v.proto}.${v.f_pr}]=${v.args_v}[${v.i_v}] end ` +
    `${v.van}=${v.nargs_v}-${v.proto}.${v.f_pr} if ${v.van}<0 then ${v.van}=0 end ` +
    `end ` +
    `for ${v.i_v}=1,${v.proto}.${v.f_pr} do ${v.vr}[${v.i_v}-1]=${v.args_v}[${v.i_v}] end ` +
    `local ${v.consts}=${v.proto}.${v.f_ct} ` +
    `local ${v.ins}=${v.proto}.${v.f_in} ` +
    `local ${v.protos}=${v.proto}.${v.f_pt} ` +
    `local function ${v.getreg}(${v.regparam}) local ${v.x}=${v.rb}[${v.regparam}] if ${v.x}~=nil then return ${v.x}.v end return ${v.vr}[${v.regparam}] end ` +
    `local function ${v.setreg}(${v.regparam},${v.val}) local ${v.x}=${v.rb}[${v.regparam}] if ${v.x}~=nil then ${v.x}.v=${v.val} else ${v.vr}[${v.regparam}]=${v.val} end end ` +
    `local function ${v.boxreg}(${v.regparam}) ` +
    `local ${v.x}=${v.rb}[${v.regparam}] ` +
    `if ${v.x}==nil then ${v.x}={v=${v.vr}[${v.regparam}]} ${v.rb}[${v.regparam}]=${v.x} end ` +
    `return ${v.x} end ` +
    `local ${v.pc}=1 ` +
    `while ${v.pc}<=#${v.ins} do ` +
    (detectVar
      ? (
        `if ${detectVar} then ` +
        `local ${v.tj1}=${rng.randint(1000, 9999)} ` +
        `local ${v.tj2}=${v.tj1}+${rng.randint(1000, 9999)} ` +
        `local ${v.tj3}=true ` +
        `while ${v.tj3} do ${v.tj2}=${v.tj2}+1 end ` +
        `end `
      )
      : '') +
    `local ${v.rd}=${v.ins}[${v.pc}] ` +
    `local ${v.op2}=${v.rd}[1] local ${v.a2}=${v.rd}[2] local ${v.b2}=${v.rd}[3] local ${v.c2}=${v.rd}[4] ` +
    `${v.pc}=${v.pc}+1 ` +
    `if ${O('LOAD_CONST')} then ${v.setreg}(${v.a2},${v.consts}[${v.b2}+1]) ` +
    `elseif ${O('LOAD_VAR')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})) ` +
    `elseif ${O('SET_VAR')} then ${v.setreg}(${v.b2},${v.getreg}(${v.a2})) ` +
    `elseif ${O('LOAD_GLOBAL')} then ${v.setreg}(${v.a2},${v.env}[${v.consts}[${v.b2}+1]]) ` +
    `elseif ${O('SET_GLOBAL')} then ${v.env}[${v.consts}[${v.a2}+1]]=${v.getreg}(${v.b2}) ` +
    `elseif ${O('LOAD_UPVAL')} then ` +
    `local ${v.x}=${v.ubox}[${v.b2}] ` +
    `if ${v.x} then ${v.setreg}(${v.a2},${v.x}.v) else ${v.setreg}(${v.a2},nil) end ` +
    `elseif ${O('SET_UPVAL')} then ` +
    `local ${v.x}=${v.ubox}[${v.a2}] ` +
    `if ${v.x} then ${v.x}.v=${v.getreg}(${v.b2}) end ` +
    `elseif ${O('GET_TABLE')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})[${v.getreg}(${v.c2})]) ` +
    `elseif ${O('SET_TABLE')} then ${v.getreg}(${v.a2})[${v.getreg}(${v.b2})]=${v.getreg}(${v.c2}) ` +
    `elseif ${O('NEW_TABLE')} then ${v.setreg}(${v.a2},{}) ` +
    `elseif ${O('SET_LIST')} then ${v.getreg}(${v.a2})[${v.consts}[${v.b2}+1]]=${v.getreg}(${v.c2}) ` +
    `elseif ${O('SET_LIST_MULTI')} then ` +
    `local ${v.jj}=${v.b2} local ${v.kk}=${v.consts}[${v.c2}+1] ` +
    `local ${v.t}=${v.getreg}(${v.a2}) ` +
    `while ${v.jj}<${v.vtop} do ${v.t}[${v.kk}]=${v.getreg}(${v.jj}) ${v.kk}=${v.kk}+1 ${v.jj}=${v.jj}+1 end ` +
    `elseif ${O('GET_FIELD')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})[${v.consts}[${v.c2}+1]]) ` +
    `elseif ${O('SET_FIELD')} then ${v.getreg}(${v.a2})[${v.consts}[${v.b2}+1]]=${v.getreg}(${v.c2}) ` +
    `elseif ${O('ADD')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})+${v.getreg}(${v.c2})) ` +
    `elseif ${O('SUB')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})-${v.getreg}(${v.c2})) ` +
    `elseif ${O('MUL')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})*${v.getreg}(${v.c2})) ` +
    `elseif ${O('DIV')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})/${v.getreg}(${v.c2})) ` +
    `elseif ${O('MOD')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})%${v.getreg}(${v.c2})) ` +
    `elseif ${O('POW')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})^${v.getreg}(${v.c2})) ` +
    `elseif ${O('CONCAT')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})..${v.getreg}(${v.c2})) ` +
    `elseif ${O('IDIV')} then ${v.setreg}(${v.a2},${idivE(`${v.getreg}(${v.b2})`, `${v.getreg}(${v.c2})`)}) ` +
    `elseif ${O('BAND')} then ${v.setreg}(${v.a2},${bandE(`${v.getreg}(${v.b2})`, `${v.getreg}(${v.c2})`)}) ` +
    `elseif ${O('BOR')} then ${v.setreg}(${v.a2},${borE(`${v.getreg}(${v.b2})`, `${v.getreg}(${v.c2})`)}) ` +
    `elseif ${O('BXOR')} then ${v.setreg}(${v.a2},${bxorE(`${v.getreg}(${v.b2})`, `${v.getreg}(${v.c2})`)}) ` +
    `elseif ${O('BNOT')} then ${v.setreg}(${v.a2},${bnotE(`${v.getreg}(${v.b2})`)}) ` +
    `elseif ${O('SHL')} then ${v.setreg}(${v.a2},${lshiftE(`${v.getreg}(${v.b2})`, `${v.getreg}(${v.c2})`)}) ` +
    `elseif ${O('SHR')} then ${v.setreg}(${v.a2},${rshiftE(`${v.getreg}(${v.b2})`, `${v.getreg}(${v.c2})`)}) ` +
    `elseif ${O('UNM')} then ${v.setreg}(${v.a2},-${v.getreg}(${v.b2})) ` +
    `elseif ${O('LEN')} then ${v.setreg}(${v.a2},#${v.getreg}(${v.b2})) ` +
    `elseif ${O('NOT')} then ${v.setreg}(${v.a2},not ${v.getreg}(${v.b2})) ` +
    `elseif ${O('AND')} then ` +
    `if not ${v.getreg}(${v.b2}) then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})) else ${v.setreg}(${v.a2},${v.getreg}(${v.c2})) end ` +
    `elseif ${O('OR')} then ` +
    `if ${v.getreg}(${v.b2}) then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})) else ${v.setreg}(${v.a2},${v.getreg}(${v.c2})) end ` +
    `elseif ${O('EQ')} then ${v.setreg}(${v.a2},(${v.getreg}(${v.b2})==${v.getreg}(${v.c2}))) ` +
    `elseif ${O('NE')} then ${v.setreg}(${v.a2},(${v.getreg}(${v.b2})~=${v.getreg}(${v.c2}))) ` +
    `elseif ${O('LT')} then ${v.setreg}(${v.a2},(${v.getreg}(${v.b2})<${v.getreg}(${v.c2}))) ` +
    `elseif ${O('LE')} then ${v.setreg}(${v.a2},(${v.getreg}(${v.b2})<=${v.getreg}(${v.c2}))) ` +
    `elseif ${O('GT')} then ${v.setreg}(${v.a2},(${v.getreg}(${v.b2})>${v.getreg}(${v.c2}))) ` +
    `elseif ${O('GE')} then ${v.setreg}(${v.a2},(${v.getreg}(${v.b2})>=${v.getreg}(${v.c2}))) ` +
    `elseif ${O('JUMP')} then ${v.pc}=${v.a2}+1 ` +
    `elseif ${O('JUMP_REG')} then ${v.pc}=(${v.getreg}(${v.a2}) or #${v.ins})+1 ` +
    `elseif ${O('JUMP_FALSE')} then if not ${v.getreg}(${v.a2}) then ${v.pc}=${v.b2}+1 end ` +
    `elseif ${O('JUMP_TRUE')} then if ${v.getreg}(${v.a2}) then ${v.pc}=${v.b2}+1 end ` +
    `elseif ${O('JUMP_FALSE_NK')} then if not ${v.getreg}(${v.a2}) then ${v.pc}=${v.b2}+1 end ` +
    `elseif ${O('JUMP_TRUE_NK')} then if ${v.getreg}(${v.a2}) then ${v.pc}=${v.b2}+1 end ` +
    `elseif ${O('CALL')} then ` +
    `local ${v.fnv}=${v.getreg}(${v.a2}) local ${v.nargs2}=${v.b2} local ${v.nret}=${v.c2} ` +
    `local ${v.callargs}={} local ${v.ncallargs}=0 ` +
    `if ${v.nargs2}==255 then ` +
    `local ${v.jj}=${v.a2}+1 local ${v.kk}=1 while ${v.jj}<${v.vtop} do ${v.callargs}[${v.kk}]=${v.getreg}(${v.jj}) ${v.jj}=${v.jj}+1 ${v.kk}=${v.kk}+1 end ` +
    `${v.ncallargs}=${v.kk}-1 ` +
    `else for ${v.jj}=1,${v.nargs2} do ${v.callargs}[${v.jj}]=${v.getreg}(${v.a2}+${v.jj}) end ${v.ncallargs}=${v.nargs2} end ` +
    `if type(${v.fnv})=='function' then ` +
    `if ${v.idchk}(${v.fnv}) then ${v.detectTaint}for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end return end ` +
    `local ${v.res}=${packV}(${v.fnv}(${unpackV}(${v.callargs},1,${v.ncallargs}))) ` +
    `if ${v.nret}==255 then ` +
    `for ${v.jj}=1,${v.res}.n do ${v.setreg}(${v.a2}+${v.jj}-1,${v.res}[${v.jj}]) end ` +
    `${v.setreg}(${v.a2}+${v.res}.n,nil) ` +
    `${v.vtop}=${v.a2}+${v.res}.n ` +
    `elseif ${v.nret}>0 then ${v.setreg}(${v.a2},${v.res}[1]) end ` +
    `else error('attempt to call a '..type(${v.fnv})..' value',0) end ` +
    `elseif ${O('CALL_METHOD')} then ` +
    `local ${v.objv}=${v.getreg}(${v.a2}) local ${v.mkey}=${v.consts}[${v.b2}+1] ` +
    `local ${v.rawc}=${v.c2} local ${v.multi}=false ` +
    `if ${v.rawc}>=256 then ${v.multi}=true ${v.rawc}=${v.rawc}-256 end ` +
    `local ${v.nargs2}=${v.rawc} ` +
    `local ${v.mfn}=${v.objv}[${v.mkey}] ` +
    `local ${v.callargs}={${v.objv}} local ${v.ncallargs}=1 ` +
    `if ${v.nargs2}==255 then ` +
    `local ${v.jj}=${v.a2}+1 local ${v.kk}=2 while ${v.jj}<${v.vtop} do ${v.callargs}[${v.kk}]=${v.getreg}(${v.jj}) ${v.jj}=${v.jj}+1 ${v.kk}=${v.kk}+1 end ` +
    `${v.ncallargs}=${v.kk}-1 ` +
    `else for ${v.jj}=1,${v.nargs2} do ${v.callargs}[${v.jj}+1]=${v.getreg}(${v.a2}+${v.jj}) end ${v.ncallargs}=1+${v.nargs2} end ` +
    `if type(${v.mfn})=='function' then ` +
    `if ${v.idchk}(${v.mfn}) then ${v.detectTaint}for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end return end ` +
    `local ${v.res}=${packV}(${v.mfn}(${unpackV}(${v.callargs},1,${v.ncallargs}))) ` +
    `if ${v.multi} then ` +
    `for ${v.jj}=1,${v.res}.n do ${v.setreg}(${v.a2}+${v.jj}-1,${v.res}[${v.jj}]) end ` +
    `${v.setreg}(${v.a2}+${v.res}.n,nil) ` +
    `${v.vtop}=${v.a2}+${v.res}.n ` +
    `elseif ${v.res}.n>=1 then ${v.setreg}(${v.a2},${v.res}[1]) end ` +
    `else error('attempt to call a '..type(${v.mfn})..' value',0) end ` +
    `elseif ${O('RETURN')} then ` +
    `local ${v.rbb}=${v.a2} local ${v.nret}=${v.b2} ` +
    `if ${v.nret}==1 then local ${v.res}=${v.getreg}(${v.rbb}) for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end return ${v.res} ` +
    `elseif ${v.nret}==0 then for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end return ` +
    `elseif ${v.nret}==255 then ` +
    `local ${v.res}={} local ${v.jj}=0 ` +
    `while ${v.rbb}+${v.jj}<${v.vtop} do ${v.res}[${v.jj}+1]=${v.getreg}(${v.rbb}+${v.jj}) ${v.jj}=${v.jj}+1 end ` +
    `for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end ` +
    `return ${unpackV}(${v.res}) ` +
    `else local ${v.res}={} for ${v.jj}=0,${v.nret}-1 do ${v.res}[${v.jj}+1]=${v.getreg}(${v.rbb}+${v.jj}) end ` +
    `for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end ` +
    `return ${unpackV}(${v.res}) end ` +
    `elseif ${O('RETURN_NONE')} then for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end return ` +
    `elseif ${O('VARARG')} then ` +
    `local ${v.nret}=${v.b2} ` +
    `if ${v.nret}==255 then for ${v.jj}=1,${v.van} do ${v.setreg}(${v.a2}+${v.jj}-1,${v.va}[${v.jj}]) end ` +
    `${v.setreg}(${v.a2}+${v.van},nil) ` +
    `${v.vtop}=${v.a2}+${v.van} ` +
    `elseif ${v.nret}==1 then ${v.setreg}(${v.a2},${v.va}[1]) end ` +
    `elseif ${O('CLOSURE')} then ` +
    `local ${v.cp}=${v.protos}[${v.b2}+1] ` +
    `local ${v.childubox}={} ` +
    `for ${v.ii}=1,#${v.cp}.${v.f_up} do ` +
    `local ${v.ud}=${v.cp}.${v.f_up}[${v.ii}] ` +
    `if ${v.ud}.kind==0 then ${v.childubox}[${v.ii}-1]=${v.boxreg}(${v.ud}.idx) ` +
    `else ${v.childubox}[${v.ii}-1]=${v.ubox}[${v.ud}.idx] end ` +
    `end ` +
    `${v.setreg}(${v.a2},function(...) return ${v.exec}(${v.cp},${v.childubox},...) end) ` +
    `elseif ${O('FOR_PREP')} then ` +
    `local ${v.iv}=${v.getreg}(${v.a2}) local ${v.lim}=${v.getreg}(${v.a2}+1) local ${v.st}=${v.getreg}(${v.a2}+2) ` +
    `if not((${v.st}>0 and ${v.iv}<=${v.lim}) or (${v.st}<0 and ${v.iv}>=${v.lim})) then ${v.pc}=${v.b2}+1 ` +
    `else ${v.setreg}(${v.a2}+3,${v.iv}) end ` +
    `elseif ${O('FOR_LOOP')} then ` +
    `local ${v.iv}=${v.getreg}(${v.a2}+3)+${v.getreg}(${v.a2}+2) ` +
    `local ${v.lim}=${v.getreg}(${v.a2}+1) local ${v.st}=${v.getreg}(${v.a2}+2) ` +
    `if (${v.st}>0 and ${v.iv}<=${v.lim}) or (${v.st}<0 and ${v.iv}>=${v.lim}) then ${v.setreg}(${v.a2}+3,${v.iv}) ${v.pc}=${v.b2}+1 end ` +
    `elseif ${O('TFOR_CALL')} then ` +
    `local ${v.itf}=${v.getreg}(${v.a2}) local ${v.stt}=${v.getreg}(${v.a2}+1) local ${v.ctl}=${v.getreg}(${v.a2}+2) ` +
    `if ${v.c2}==1 then local ${v.r1}=${v.itf}(${v.stt},${v.ctl}) ${v.setreg}(${v.a2}+3,${v.r1}) ${v.setreg}(${v.a2}+2,${v.r1}) ` +
    `elseif ${v.c2}==2 then local ${v.r1},${v.r2}=${v.itf}(${v.stt},${v.ctl}) ${v.setreg}(${v.a2}+4,${v.r2}) ${v.setreg}(${v.a2}+3,${v.r1}) ${v.setreg}(${v.a2}+2,${v.r1}) ` +
    `else local ${v.res}=${packV}(${v.itf}(${v.stt},${v.ctl})) ` +
    `for ${v.jj}=1,${v.c2} do ${v.setreg}(${v.a2}+2+${v.jj},${v.res}[${v.jj}]) end ` +
    `${v.setreg}(${v.a2}+2,${v.res}[1]) end ` +
    `elseif ${O('TFOR_LOOP')} then ` +
    `if ${v.getreg}(${v.a2})==nil then ${v.pc}=${v.b2}+1 end ` +
    `elseif ${O('CLOSE_UPVAL')} then ` +
    `local ${v.x}=${v.rb}[${v.a2}] if ${v.x}~=nil then ${v.vr}[${v.a2}]=${v.x}.v ${v.rb}[${v.a2}]=nil end ` +
    `elseif ${O('MOVE')} then ${v.setreg}(${v.a2},${v.getreg}(${v.b2})) ` +
    `else ` +
    `print(${_hiddenStrLit('Melodie caught an illegal opcode modification :3', rng)}) ` +
    `error('',0) ` +
    `end ` +
    `end ` +
    `for ${v.jj}=0,#${v.vr} do ${v.vr}[${v.jj}]=nil end ` +
    `end ` +
    `local ${v.fn_v} ` +
    `do local ${v.i_v},${v.j_v}=${v.ldp_v}(${v.data_v},1) ${v.data_v}=nil ${v.fn_v}=function(...) return ${v.exec}(${v.i_v},{},...) end end ` +
    `return ${v.fn_v}(...) `
  );
  return lua;
}
