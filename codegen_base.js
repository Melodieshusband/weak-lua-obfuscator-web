import { Buf as Buffer } from './compat.js';
import { CHACHA_CONST, CHACHA_ROUNDS, MASK32 } from './crypto.js';
import { createRng } from './rng.js';

export const WEAK_VERSION = '2.4';
export const WEAK_REPO_URL = 'https://github.com/Melodieshusband/Weak-Lua-Obfuscator';

let _usedNames = new Set();
let _nameRng = null;

const _CONFUSABLES = ['l', 'I', 'O', 'o', '0', '1'];
const _ASCII_LETTERS_AND_UNDER = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_';
const _LUA_KEYWORDS = new Set([
  'and', 'break', 'continue', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function',
  'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true',
  'until', 'while',
]);

export function resetNames() {
  _usedNames = new Set();
  _nameRng = createRng();
}

export function genName(rng = null) {
  const r = rng || _nameRng || createRng();
  while (true) {
    const length = r.randint(3, 5);
    const first = _ASCII_LETTERS_AND_UNDER[r.randbelow(_ASCII_LETTERS_AND_UNDER.length)];
    let rest = '';
    for (let i = 0; i < length - 1; i++) {
      rest += _CONFUSABLES[r.randbelow(_CONFUSABLES.length)];
    }
    const name = first + rest;
    if (!_usedNames.has(name) && !_LUA_KEYWORDS.has(name)) {
      _usedNames.add(name);
      return name;
    }
  }
}

export function loaderExpr() {
  return (
    "((type(CompileString)=='function') and function(s,n) " +
    "local f,e=CompileString(s,n or '=(obf)',false) " +
    "if type(f)~='function' then error(e or '',0) end " +
    "return f end) or loadstring or load"
  );
}

export const DEFLATE_LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
export const DEFLATE_LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
export const DEFLATE_DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
export const DEFLATE_DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
export const DEFLATE_CLEN_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

export function deflateTablesBlob() {
  const segs = [DEFLATE_LEN_BASE, DEFLATE_LEN_EXTRA, DEFLATE_DIST_BASE, DEFLATE_DIST_EXTRA, DEFLATE_CLEN_ORDER];
  return segs.map((seg) => seg.join(',')).join(';');
}

const _SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const _SHA256_H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

export function buildSha256HmacRuntime(target = 'luau') {
  const bandFn = genName();
  const borFn = genName();
  const bxorFn = genName();
  const lshiftFn = genName();
  const rshiftFn = genName();

  let headerDefs;
  if (target === 'lua53' || target === 'lua54' || target === 'lua55' || target === 'fivem') {
    headerDefs = (
      `local function ${bandFn}(a,b) return a&b end ` +
      `local function ${borFn}(a,b) return a|b end ` +
      `local function ${bxorFn}(a,b) return a~b end ` +
      `local function ${lshiftFn}(a,b) return (a<<b)&4294967295 end ` +
      `local function ${rshiftFn}(a,b) return (a&4294967295)>>b end `
    );
  } else if (target === 'luajit' || target === 'glua') {
    headerDefs = (
      `local ${bandFn},${borFn},${bxorFn},${lshiftFn},${rshiftFn}=` +
      `bit.band,bit.bor,bit.bxor,bit.lshift,bit.rshift `
    );
  } else if (target === 'lua51') {
    headerDefs = (
      `local function ${bandFn}(a,b) local r,m=0,1 a,b=a%4294967296,b%4294967296 while a>0 and b>0 do if a%2==1 and b%2==1 then r=r+m end a,b=math.floor(a/2),math.floor(b/2) m=m*2 end return r end ` +
      `local function ${borFn}(a,b) local r,m=0,1 a,b=a%4294967296,b%4294967296 while a>0 or b>0 do if a%2==1 or b%2==1 then r=r+m end a,b=math.floor(a/2),math.floor(b/2) m=m*2 end return r end ` +
      `local function ${bxorFn}(a,b) local r,m=0,1 a,b=a%4294967296,b%4294967296 while a>0 or b>0 do local ab,bb=a%2,b%2 if ab~=bb then r=r+m end a,b=math.floor(a/2),math.floor(b/2) m=m*2 end return r end ` +
      `local function ${lshiftFn}(a,b) return ((a%4294967296)*(2^b))%4294967296 end ` +
      `local function ${rshiftFn}(a,b) return math.floor((a%4294967296)/(2^b)) end `
    );
  } else {
    headerDefs = (
      `local ${bandFn},${borFn},${bxorFn},${lshiftFn},${rshiftFn}=` +
      `bit32.band,bit32.bor,bit32.bxor,bit32.lshift,bit32.rshift `
    );
  }

  const rrotFn = genName();
  headerDefs += `local function ${rrotFn}(x,n) return ${borFn}(${rshiftFn}(x,n),${lshiftFn}(x,32-n)) end `;

  const chFn = genName();
  const majFn = genName();
  const bs0Fn = genName();
  const bs1Fn = genName();
  const ls0Fn = genName();
  const ls1Fn = genName();
  headerDefs += (
    `local function ${chFn}(x,y,z) return ${bxorFn}(${bandFn}(x,y),${bandFn}(4294967295-x,z)) end ` +
    `local function ${majFn}(x,y,z) return ${bxorFn}(${bxorFn}(${bandFn}(x,y),${bandFn}(x,z)),${bandFn}(y,z)) end ` +
    `local function ${bs0Fn}(x) return ${bxorFn}(${bxorFn}(${rrotFn}(x,2),${rrotFn}(x,13)),${rrotFn}(x,22)) end ` +
    `local function ${bs1Fn}(x) return ${bxorFn}(${bxorFn}(${rrotFn}(x,6),${rrotFn}(x,11)),${rrotFn}(x,25)) end ` +
    `local function ${ls0Fn}(x) return ${bxorFn}(${bxorFn}(${rrotFn}(x,7),${rrotFn}(x,18)),${rshiftFn}(x,3)) end ` +
    `local function ${ls1Fn}(x) return ${bxorFn}(${bxorFn}(${rrotFn}(x,17),${rrotFn}(x,19)),${rshiftFn}(x,10)) end `
  );

  const ktV = genName();
  headerDefs += `local ${ktV}={${_SHA256_K.join(',')}} `;

  const shaFn = genName();
  const msgV = genName(), mlV = genName(), paddedV = genName(), iV = genName();
  const blV = genName(), hiV = genName(), loV = genName(), hV = genName();
  const chunkV = genName(), wV = genName(), jV = genName();
  const aV = genName(), bV = genName(), cV = genName(), dV = genName();
  const eV = genName(), fV = genName(), gV = genName(), hhV = genName();
  const t1V = genName(), t2V = genName(), outbV = genName(), hvV = genName();

  headerDefs += (
    `local function ${shaFn}(${msgV}) ` +
    `local ${mlV}=#${msgV} ` +
    `local ${paddedV}={} ` +
    `for ${iV}=1,${mlV} do ${paddedV}[${iV}]=${msgV}[${iV}] end ` +
    `${paddedV}[#${paddedV}+1]=128 ` +
    `while (#${paddedV}%64)~=56 do ${paddedV}[#${paddedV}+1]=0 end ` +
    `local ${blV}=${mlV}*8 ` +
    `local ${hiV}=math.floor(${blV}/4294967296) ` +
    `local ${loV}=${blV}%4294967296 ` +
    `for ${iV}=3,0,-1 do ${paddedV}[#${paddedV}+1]=${rshiftFn}(${hiV},${iV}*8)%256 end ` +
    `for ${iV}=3,0,-1 do ${paddedV}[#${paddedV}+1]=${rshiftFn}(${loV},${iV}*8)%256 end ` +
    `local ${hV}={${_SHA256_H.join(',')}} ` +
    `for ${chunkV}=1,#${paddedV},64 do ` +
    `local ${wV}={} ` +
    `for ${iV}=0,15 do ` +
    `local ${jV}=${chunkV}+${iV}*4 ` +
    `${wV}[${iV}+1]=${paddedV}[${jV}]*16777216+${paddedV}[${jV}+1]*65536+${paddedV}[${jV}+2]*256+${paddedV}[${jV}+3] ` +
    `end ` +
    `for ${iV}=17,64 do ` +
    `${wV}[${iV}]=(${ls1Fn}(${wV}[${iV}-2])+${wV}[${iV}-7]+${ls0Fn}(${wV}[${iV}-15])+${wV}[${iV}-16])%4294967296 ` +
    `end ` +
    `local ${aV},${bV},${cV},${dV},${eV},${fV},${gV},${hhV}=${hV}[1],${hV}[2],${hV}[3],${hV}[4],${hV}[5],${hV}[6],${hV}[7],${hV}[8] ` +
    `for ${iV}=1,64 do ` +
    `local ${t1V}=(${hhV}+${bs1Fn}(${eV})+${chFn}(${eV},${fV},${gV})+${ktV}[${iV}]+${wV}[${iV}])%4294967296 ` +
    `local ${t2V}=(${bs0Fn}(${aV})+${majFn}(${aV},${bV},${cV}))%4294967296 ` +
    `${hhV}=${gV} ${gV}=${fV} ${fV}=${eV} ${eV}=(${dV}+${t1V})%4294967296 ` +
    `${dV}=${cV} ${cV}=${bV} ${bV}=${aV} ${aV}=(${t1V}+${t2V})%4294967296 ` +
    `end ` +
    `${hV}[1]=(${hV}[1]+${aV})%4294967296 ${hV}[2]=(${hV}[2]+${bV})%4294967296 ` +
    `${hV}[3]=(${hV}[3]+${cV})%4294967296 ${hV}[4]=(${hV}[4]+${dV})%4294967296 ` +
    `${hV}[5]=(${hV}[5]+${eV})%4294967296 ${hV}[6]=(${hV}[6]+${fV})%4294967296 ` +
    `${hV}[7]=(${hV}[7]+${gV})%4294967296 ${hV}[8]=(${hV}[8]+${hhV})%4294967296 ` +
    `end ` +
    `local ${outbV}={} ` +
    `for ${iV}=1,8 do ` +
    `local ${hvV}=${hV}[${iV}] ` +
    `${outbV}[#${outbV}+1]=${rshiftFn}(${hvV},24)%256 ` +
    `${outbV}[#${outbV}+1]=${rshiftFn}(${hvV},16)%256 ` +
    `${outbV}[#${outbV}+1]=${rshiftFn}(${hvV},8)%256 ` +
    `${outbV}[#${outbV}+1]=${hvV}%256 ` +
    `end ` +
    `return ${outbV} ` +
    `end `
  );

  const hmacFn = genName();
  const keyV = genName(), hmsgV = genName(), kbV = genName(), hi2V = genName();
  const ipV = genName(), opV = genName(), innerV = genName(), outerV = genName(), catV = genName();
  headerDefs += (
    `function ${hmacFn}(${keyV},${hmsgV}) ` +
    `local ${kbV}={} ` +
    `for ${hi2V}=1,64 do ${kbV}[${hi2V}]=${keyV}[${hi2V}] or 0 end ` +
    `local ${ipV}={} local ${opV}={} ` +
    `for ${hi2V}=1,64 do ${ipV}[${hi2V}]=${bxorFn}(${kbV}[${hi2V}],54) ${opV}[${hi2V}]=${bxorFn}(${kbV}[${hi2V}],92) end ` +
    `local ${catV}={} ` +
    `for ${hi2V}=1,64 do ${catV}[${hi2V}]=${ipV}[${hi2V}] end ` +
    `for ${hi2V}=1,#${hmsgV} do ${catV}[64+${hi2V}]=${hmsgV}[${hi2V}] end ` +
    `local ${innerV}=${shaFn}(${catV}) ` +
    `local ${outerV}={} ` +
    `for ${hi2V}=1,64 do ${outerV}[${hi2V}]=${opV}[${hi2V}] end ` +
    `for ${hi2V}=1,32 do ${outerV}[64+${hi2V}]=${innerV}[${hi2V}] end ` +
    `return ${shaFn}(${outerV}) ` +
    `end `
  );

  return [`local ${hmacFn} do ${headerDefs} end `, hmacFn];
}

export function buildInflateRuntime(target = 'luau') {
  const bandFn = genName();
  const borFn = genName();
  const lshiftFn = genName();
  const rshiftFn = genName();

  let headerDefs;
  if (target === 'lua53' || target === 'lua54' || target === 'lua55' || target === 'fivem') {
    headerDefs = (
      `local function ${bandFn}(a,b) return a&b end ` +
      `local function ${borFn}(a,b) return a|b end ` +
      `local function ${lshiftFn}(a,b) return (a<<b)&4294967295 end ` +
      `local function ${rshiftFn}(a,b) return ((a&4294967295)>>b)&4294967295 end `
    );
  } else if (target === 'luajit' || target === 'glua') {
    headerDefs = `local ${bandFn},${borFn},${lshiftFn},${rshiftFn}=bit.band,bit.bor,bit.lshift,bit.rshift `;
  } else if (target === 'lua51') {
    headerDefs = (
      `local function ${bandFn}(a,b) local r,m=0,1 a,b=a%4294967296,b%4294967296 while a>0 and b>0 do if a%2==1 and b%2==1 then r=r+m end a,b=math.floor(a/2),math.floor(b/2) m=m*2 end return r end ` +
      `local function ${borFn}(a,b) local r,m=0,1 a,b=a%4294967296,b%4294967296 while a>0 or b>0 do if a%2==1 or b%2==1 then r=r+m end a,b=math.floor(a/2),math.floor(b/2) m=m*2 end return r end ` +
      `local function ${lshiftFn}(a,b) return ((a%4294967296)*(2^b))%4294967296 end ` +
      `local function ${rshiftFn}(a,b) return math.floor((a%4294967296)/(2^b)) end `
    );
  } else {
    headerDefs = `local ${bandFn},${borFn},${lshiftFn},${rshiftFn}=bit32.band,bit32.bor,bit32.lshift,bit32.rshift `;
  }

  const band = bandFn, bor = borFn, lshift = lshiftFn, rshift = rshiftFn;
  const n = {};
  for (const key of [
    'reader', 'getbit', 'getbits', 'construct', 'decodesym', 'inflateblock',
    'inflatedynamic', 'inflatestored', 'inflatemain', 'buildfixed',
    'fixedlit', 'fixeddist', 'lenbase', 'lenextra', 'distbase', 'distextra',
    'clenorder', 'r1', 'bval', 'n1', 'i1', 'count1', 'sym1', 'offs1', 'len1',
    'symbol1', 'h1', 'code1', 'first1', 'index1', 'cnt1', 'len2', 'out1',
    'littree1', 'disttree1', 'sym2', 'idx1', 'length1', 'dsym1', 'dist1',
    'start1', 'i2', 'litlen1', 'i3', 'dist2', 'i4', 'hlit1', 'hdist1',
    'hclen1', 'clenlen1', 'i5', 'clentree1', 'lengths1', 'n2', 'sym3',
    'rep1', 'prev1', 'i6', 'litlen2', 'i7', 'distlen1', 'i8', 'littree2',
    'disttree2', 'data1', 'out2', 'len3', 'i9', 'bfinal1', 'btype1', 'out3',
    'fl1', 'fd1', 'data2', 'splitv', 'ssep', 'sres', 'spos', 'sidx',
    'parsetables', 'pblob', 'psegs', 'pout', 'pi', 'pnums', 'parr', 'pj',
  ]) {
    n[key] = genName();
  }

  const src = (
    `local function ${n.getbit}(${n.r1}) ` +
    `if ${n.r1}.n==0 then ${n.r1}.b=${n.r1}.d[${n.r1}.p] ${n.r1}.p=${n.r1}.p+1 ${n.r1}.n=8 end ` +
    `local ${n.bval}=${band}(${n.r1}.b,1) ${n.r1}.b=${rshift}(${n.r1}.b,1) ${n.r1}.n=${n.r1}.n-1 ` +
    `return ${n.bval} end ` +
    `local function ${n.getbits}(${n.r1},${n.n1}) ` +
    `local ${n.bval}=0 ` +
    `for ${n.i1}=0,${n.n1}-1,1 do ${n.bval}=${bor}(${n.bval},${lshift}(${n.getbit}(${n.r1}),${n.i1})) end ` +
    `return ${n.bval} end ` +
    `local function ${n.construct}(${n.len1},${n.n1}) ` +
    `local ${n.count1}={} for ${n.i1}=0,15,1 do ${n.count1}[${n.i1}]=0 end ` +
    `for ${n.sym1}=1,${n.n1},1 do ${n.count1}[${n.len1}[${n.sym1}]]=${n.count1}[${n.len1}[${n.sym1}]]+1 end ` +
    `${n.count1}[0]=0 ` +
    `local ${n.offs1}={} ${n.offs1}[1]=0 ` +
    `for ${n.i1}=1,14,1 do ${n.offs1}[${n.i1}+1]=${n.offs1}[${n.i1}]+${n.count1}[${n.i1}] end ` +
    `local ${n.symbol1}={} ` +
    `for ${n.sym1}=1,${n.n1},1 do ` +
    `local ${n.len2}=${n.len1}[${n.sym1}] ` +
    `if ${n.len2}~=0 then ${n.offs1}[${n.len2}]=${n.offs1}[${n.len2}]+1 ${n.symbol1}[${n.offs1}[${n.len2}]]=${n.sym1}-1 end ` +
    `end ` +
    `return {count=${n.count1},symbol=${n.symbol1}} end ` +
    `local function ${n.decodesym}(${n.r1},${n.h1}) ` +
    `local ${n.code1}=0 local ${n.first1}=0 local ${n.index1}=0 ` +
    `for ${n.len2}=1,15,1 do ` +
    `${n.code1}=${bor}(${n.code1},${n.getbit}(${n.r1})) ` +
    `local ${n.cnt1}=${n.h1}.count[${n.len2}] ` +
    `if ${n.code1}-${n.first1}<${n.cnt1} then return ${n.h1}.symbol[${n.index1}+(${n.code1}-${n.first1})+1] end ` +
    `${n.index1}=${n.index1}+${n.cnt1} ${n.first1}=${n.first1}+${n.cnt1} ` +
    `${n.first1}=${lshift}(${n.first1},1) ${n.code1}=${lshift}(${n.code1},1) ` +
    `end ` +
    `error('',0) end ` +
    `local function ${n.splitv}(${n.pblob},${n.ssep}) ` +
    `local ${n.sres}={} local ${n.spos}=1 ` +
    `while true do ` +
    `local ${n.sidx}=string.find(${n.pblob},${n.ssep},${n.spos},true) ` +
    `if not ${n.sidx} then ${n.sres}[#${n.sres}+1]=string.sub(${n.pblob},${n.spos}) break end ` +
    `${n.sres}[#${n.sres}+1]=string.sub(${n.pblob},${n.spos},${n.sidx}-1) ${n.spos}=${n.sidx}+1 ` +
    `end return ${n.sres} end ` +
    `function ${n.parsetables}(${n.pblob}) ` +
    `local ${n.psegs}=${n.splitv}(${n.pblob},';') ` +
    `local ${n.pout}={} ` +
    `for ${n.pi}=1,#${n.psegs},1 do ` +
    `local ${n.pnums}=${n.splitv}(${n.psegs}[${n.pi}],',') ` +
    `local ${n.parr}={} ` +
    `for ${n.pj}=1,#${n.pnums},1 do ${n.parr}[${n.pj}]=tonumber(${n.pnums}[${n.pj}]) end ` +
    `${n.pout}[${n.pi}]=${n.parr} end ` +
    `return ${n.pout} end ` +
    `local function ${n.inflateblock}(${n.r1},${n.out1},${n.littree1},${n.disttree1}) ` +
    `while true do ` +
    `local ${n.sym2}=${n.decodesym}(${n.r1},${n.littree1}) ` +
    `if ${n.sym2}<256 then ${n.out1}[#${n.out1}+1]=${n.sym2} ` +
    `elseif ${n.sym2}==256 then return ` +
    `else ` +
    `local ${n.idx1}=${n.sym2}-257 ` +
    `local ${n.length1}=${n.lenbase}[${n.idx1}+1]+${n.getbits}(${n.r1},${n.lenextra}[${n.idx1}+1]) ` +
    `local ${n.dsym1}=${n.decodesym}(${n.r1},${n.disttree1}) ` +
    `local ${n.dist1}=${n.distbase}[${n.dsym1}+1]+${n.getbits}(${n.r1},${n.distextra}[${n.dsym1}+1]) ` +
    `local ${n.start1}=#${n.out1}-${n.dist1}+1 ` +
    `for ${n.i2}=0,${n.length1}-1,1 do ${n.out1}[#${n.out1}+1]=${n.out1}[${n.start1}+${n.i2}] end ` +
    `end end end ` +
    `local function ${n.inflatedynamic}(${n.r1},${n.out1}) ` +
    `local ${n.hlit1}=${n.getbits}(${n.r1},5)+257 ` +
    `local ${n.hdist1}=${n.getbits}(${n.r1},5)+1 ` +
    `local ${n.hclen1}=${n.getbits}(${n.r1},4)+4 ` +
    `local ${n.clenlen1}={} for ${n.i3}=1,19,1 do ${n.clenlen1}[${n.i3}]=0 end ` +
    `for ${n.i3}=1,${n.hclen1},1 do ${n.clenlen1}[${n.clenorder}[${n.i3}]+1]=${n.getbits}(${n.r1},3) end ` +
    `local ${n.clentree1}=${n.construct}(${n.clenlen1},19) ` +
    `local ${n.lengths1}={} local ${n.n2}=0 ` +
    `while ${n.n2}<${n.hlit1}+${n.hdist1} do ` +
    `local ${n.sym3}=${n.decodesym}(${n.r1},${n.clentree1}) ` +
    `if ${n.sym3}<16 then ${n.n2}=${n.n2}+1 ${n.lengths1}[${n.n2}]=${n.sym3} ` +
    `elseif ${n.sym3}==16 then ` +
    `local ${n.rep1}=${n.getbits}(${n.r1},2)+3 local ${n.prev1}=${n.lengths1}[${n.n2}] ` +
    `for ${n.i4}=1,${n.rep1},1 do ${n.n2}=${n.n2}+1 ${n.lengths1}[${n.n2}]=${n.prev1} end ` +
    `elseif ${n.sym3}==17 then ` +
    `local ${n.rep1}=${n.getbits}(${n.r1},3)+3 ` +
    `for ${n.i4}=1,${n.rep1},1 do ${n.n2}=${n.n2}+1 ${n.lengths1}[${n.n2}]=0 end ` +
    `else ` +
    `local ${n.rep1}=${n.getbits}(${n.r1},7)+11 ` +
    `for ${n.i4}=1,${n.rep1},1 do ${n.n2}=${n.n2}+1 ${n.lengths1}[${n.n2}]=0 end ` +
    `end end ` +
    `local ${n.litlen1}={} for ${n.i3}=1,${n.hlit1},1 do ${n.litlen1}[${n.i3}]=${n.lengths1}[${n.i3}] end ` +
    `local ${n.distlen1}={} for ${n.i3}=1,${n.hdist1},1 do ${n.distlen1}[${n.i3}]=${n.lengths1}[${n.hlit1}+${n.i3}] end ` +
    `local ${n.littree2}=${n.construct}(${n.litlen1},${n.hlit1}) ` +
    `local ${n.disttree2}=${n.construct}(${n.distlen1},${n.hdist1}) ` +
    `${n.inflateblock}(${n.r1},${n.out1},${n.littree2},${n.disttree2}) end ` +
    `local function ${n.inflatestored}(${n.r1},${n.out1}) ` +
    `${n.r1}.b=0 ${n.r1}.n=0 ` +
    `local ${n.len3}=${n.r1}.d[${n.r1}.p]+${n.r1}.d[${n.r1}.p+1]*256 ` +
    `${n.r1}.p=${n.r1}.p+4 ` +
    `for ${n.i9}=0,${n.len3}-1,1 do ${n.out1}[#${n.out1}+1]=${n.r1}.d[${n.r1}.p+${n.i9}] end ` +
    `${n.r1}.p=${n.r1}.p+${n.len3} end ` +
    `local function ${n.buildfixed}() ` +
    `local ${n.litlen2}={} ` +
    `for ${n.i6}=1,144,1 do ${n.litlen2}[${n.i6}]=8 end ` +
    `for ${n.i6}=145,256,1 do ${n.litlen2}[${n.i6}]=9 end ` +
    `for ${n.i6}=257,280,1 do ${n.litlen2}[${n.i6}]=7 end ` +
    `for ${n.i6}=281,288,1 do ${n.litlen2}[${n.i6}]=8 end ` +
    `local ${n.dist2}={} for ${n.i7}=1,30,1 do ${n.dist2}[${n.i7}]=5 end ` +
    `return ${n.construct}(${n.litlen2},288),${n.construct}(${n.dist2},30) end ` +
    `local ${n.fixedlit},${n.fixeddist}=${n.buildfixed}() ` +
    `function ${n.inflatemain}(${n.data2}) ` +
    `local ${n.r1}={d=${n.data2},p=1,b=0,n=0} ` +
    `local ${n.out3}={} ` +
    `while true do ` +
    `local ${n.bfinal1}=${n.getbit}(${n.r1}) ` +
    `local ${n.btype1}=${n.getbits}(${n.r1},2) ` +
    `if ${n.btype1}==0 then ${n.inflatestored}(${n.r1},${n.out3}) ` +
    `elseif ${n.btype1}==1 then ${n.inflateblock}(${n.r1},${n.out3},${n.fixedlit},${n.fixeddist}) ` +
    `elseif ${n.btype1}==2 then ${n.inflatedynamic}(${n.r1},${n.out3}) ` +
    `else error('',0) end ` +
    `if ${n.bfinal1}==1 then break end end ` +
    `return ${n.out3} end `
  );

  const tableInfo = {
    lenbase: n.lenbase,
    lenextra: n.lenextra,
    distbase: n.distbase,
    distextra: n.distextra,
    clenorder: n.clenorder,
    parsetables: n.parsetables,
  };
  const fwd = (
    `local ${n.lenbase},${n.lenextra},${n.distbase},${n.distextra},${n.clenorder} ` +
    `local ${n.parsetables} local ${n.inflatemain} `
  );
  return [`${fwd}do ${headerDefs}${src} end `, n.inflatemain, tableInfo];
}

export function buildRuntimeHeader(seeds, varK, varQ, varG, varB, varF, varV, wmVar, target = 'luau', noHmac = false, detectVar = null, useLoadstring = false) {
  const [inflateSrc, inflateFnV, inflateTables] = buildInflateRuntime(target);
  const [hmacSrc, hmacFnV] = noHmac ? ['', null] : buildSha256HmacRuntime(target);

  const flagV = genName(), bodyV = genName(), biV = genName(), decvV = genName();
  const charsV = genName(), ci2V = genName(), qrV = genName(), blkV = genName();
  const ksV = genName(), shuffleFn = genName(), alphaV = genName(), NV = genName();
  const RAV = genName(), g3 = genName(), xorbV = genName(), sb = genName();
  const sc = genName(), keyV = genName(), nbV = genName(), wV = genName();
  const stV = genName(), floorV = genName(), outwV = genName(), outksV = genName();
  const cntV = genName(), posV = genName(), wordsV = genName(), wvV = genName();
  const ciV = genName(), anwV = genName(), kshV = genName(), baseV = genName();
  const valvV = genName(), jvV = genName(), iwV = genName(), ioutV = genName();
  const iksV = genName(), ishufV = genName(), ishuf2V = genName(), alV = genName();
  const hhV = genName(), llV = genName(), kkV = genName(), ccV = genName();
  const ddV = genName(), ig3V = genName(), nwordsV = genName(), nloV = genName();
  const nhiV = genName(), nvV = genName(), luV = genName(), riV = genName();
  const parA = genName(), parB = genName(), parC = genName(), parD = genName();
  const parCounter = genName(), parN1 = genName(), parN2 = genName(), parN3 = genName();
  const parOutlen = genName(), parGa = genName();
  const parKaA = genName(), parKaB1 = genName(), parKaB2 = genName(), parKaB3 = genName();
  const parKaB4 = genName(), parKaD1 = genName(), parKaD2 = genName();
  const resultV = genName(), wmQV = genName();

  const key = seeds.KEY;
  const nonceBase = seeds.NONCE_BASE;
  const [c0, c1, c2, c3] = seeds.CC ?? CHACHA_CONST;
  const [rot1, rot2, rot3, rot4] = seeds.ROT ?? [16, 12, 8, 7];

  const keyRng = createRng();
  const drvV = genName();
  const drvAccV = genName();
  const drvTickV = genName();
  const drvSaltV = genName();
  const drvSeed = keyRng.randint(0, MASK32);
  const drvMix = (keyRng.randint(0, MASK32) | 1) >>> 0;

  const isNativeOps = target === 'lua53' || target === 'lua54' || target === 'lua55' || target === 'fivem';
  const isLuajit = target === 'luajit' || target === 'glua';
  const isLua51 = target === 'lua51';

  let headerPrims, emitXor, drvPrologue;
  if (isNativeOps) {
    headerPrims = '';
    emitXor = (a, b) => `((${a})~(${b}))`;
    drvPrologue = (
      `local ${drvAccV}=${drvSeed} local ${drvTickV}=0 ` +
      `local function ${drvV}(${drvSaltV}) ` +
      `${drvTickV}=(${drvTickV}+1)&4294967295 ` +
      `${drvAccV}=(((${drvAccV}+${drvSaltV}+${drvTickV}+${drvMix})&4294967295)~(((({${drvAccV}<<7)&4294967295)|((${drvAccV}&4294967295)>>25))&4294967295)) ` +
      `return ${drvAccV} end `
    );
    drvPrologue = (
      `local ${drvAccV}=${drvSeed} local ${drvTickV}=0 ` +
      `local function ${drvV}(${drvSaltV}) ` +
      `${drvTickV}=(${drvTickV}+1)&4294967295 ` +
      `${drvAccV}=(((${drvAccV}+${drvSaltV}+${drvTickV}+${drvMix})&4294967295)~((((${drvAccV}<<7)&4294967295)|((${drvAccV}&4294967295)>>25))&4294967295)) ` +
      `return ${drvAccV} end `
    );
  } else if (isLuajit) {
    const bitlibV = genName();
    const bandV = genName(), bxorV = genName(), rolV = genName(), borV = genName(), lshiftV = genName(), rshiftV = genName();
    headerPrims = `local ${bitlibV}=bit local ${bandV},${borV},${bxorV},${rolV},${lshiftV},${rshiftV}=${bitlibV}.band,${bitlibV}.bor,${bitlibV}.bxor,${bitlibV}.rol,${bitlibV}.lshift,${bitlibV}.rshift `;
    emitXor = (a, b) => `${bxorV}(${a},${b})`;
    drvPrologue = (
      `local ${drvAccV}=${drvSeed} local ${drvTickV}=0 ` +
      `local function ${drvV}(${drvSaltV}) ` +
      `${drvTickV}=(${drvTickV}+1)%4294967296 ` +
      `${drvAccV}=${bxorV}((${drvAccV}+${drvSaltV}+${drvTickV}+${drvMix})%4294967296,${rolV}(${drvAccV},7)%4294967296) ` +
      `return ${drvAccV} end `
    );
  } else if (isLua51) {
    const bandV = genName(), bxorV = genName(), lrotV = genName(), borV = genName(), lshiftV = genName(), rshiftV = genName();
    headerPrims = (
      `local function ${bandV}(a,b) local r,m=0,1 a,b=a%4294967296,b%4294967296 while a>0 and b>0 do if a%2==1 and b%2==1 then r=r+m end a,b=math.floor(a/2),math.floor(b/2) m=m*2 end return r end ` +
      `local function ${borV}(a,b) local r,m=0,1 a,b=a%4294967296,b%4294967296 while a>0 or b>0 do if a%2==1 or b%2==1 then r=r+m end a,b=math.floor(a/2),math.floor(b/2) m=m*2 end return r end ` +
      `local function ${bxorV}(a,b) local r,m=0,1 a,b=a%4294967296,b%4294967296 while a>0 or b>0 do local ra,rb=a%2,b%2 if ra~=rb then r=r+m end a,b=math.floor(a/2),math.floor(b/2) m=m*2 end return r end ` +
      `local function ${lshiftV}(a,b) return ((a%4294967296)*(2^b))%4294967296 end ` +
      `local function ${rshiftV}(a,b) return math.floor((a%4294967296)/(2^b)) end ` +
      `local function ${lrotV}(a,n) n=n%32 if n==0 then return a%4294967296 end return ${borV}(${lshiftV}(a,n),${rshiftV}(a,32-n)) end `
    );
    emitXor = (a, b) => `${bxorV}(${a},${b})`;
    drvPrologue = (
      `local ${drvAccV}=${drvSeed} local ${drvTickV}=0 ` +
      `local function ${drvV}(${drvSaltV}) ` +
      `${drvTickV}=(${drvTickV}+1)%4294967296 ` +
      `${drvAccV}=${bxorV}((${drvAccV}+${drvSaltV}+${drvTickV}+${drvMix})%4294967296,${lrotV}(${drvAccV},7)) ` +
      `return ${drvAccV} end `
    );
  } else {
    headerPrims = '';
    emitXor = (a, b) => `bit32.bxor(${a},${b})`;
    drvPrologue = (
      `local ${drvAccV}=${drvSeed} local ${drvTickV}=0 ` +
      `local function ${drvV}(${drvSaltV}) ` +
      `${drvTickV}=(${drvTickV}+1)%4294967296 ` +
      `${drvAccV}=bit32.bxor((${drvAccV}+${drvSaltV}+${drvTickV}+${drvMix})%4294967296,bit32.lrotate(${drvAccV},7)) ` +
      `return ${drvAccV} end `
    );
  }

  const drvState = { acc: drvSeed >>> 0, tick: 0 };
  function drvPredict(salt) {
    drvState.tick = (drvState.tick + 1) >>> 0;
    const oldAcc = drvState.acc >>> 0;
    const left = (oldAcc + (salt >>> 0) + drvState.tick + drvMix) >>> 0;
    const rot = ((oldAcc << 7) | (oldAcc >>> 25)) >>> 0;
    const newAcc = (left ^ rot) >>> 0;
    drvState.acc = newAcc;
    return newAcc;
  }

  function scatterValue(value) {
    const valU = value >>> 0;
    const nParts = keyRng.randint(4, 7);
    const useXorTerms = keyRng.random() < 0.5;
    const shares = [];
    for (let i = 0; i < nParts - 1; i++) shares.push(keyRng.randint(0, MASK32));
    if (useXorTerms) {
      let acc = 0;
      for (const s of shares) acc = (acc ^ s) >>> 0;
      shares.push((acc ^ valU) >>> 0);
    } else {
      let acc = 0;
      for (const s of shares) acc = (acc + s) >>> 0;
      shares.push((valU - acc) >>> 0);
    }
    keyRng.shuffle(shares);

    const terms = [];
    const decls = [];
    const localPool = new Map();
    const drvIdx = keyRng.randrange(shares.length);
    for (let i = 0; i < shares.length; i++) {
      const sv = shares[i] >>> 0;
      if (i === drvIdx && i !== 0) {
        const salt = keyRng.randint(0, MASK32);
        const output = drvPredict(salt);
        const dn = genName();
        decls.push(`local ${dn}=${drvV}(${salt}) `);
        if (useXorTerms) {
          const fixup = (output ^ sv) >>> 0;
          terms.push(emitXor(dn, fixup));
        } else {
          const fixup = (sv - output) >>> 0;
          terms.push(`(${dn}+${fixup})%4294967296`);
        }
        continue;
      }
      const mode = keyRng.randint(0, 2);
      if (mode === 0 || i === 0) {
        terms.push(String(sv));
      } else if (mode === 1) {
        const pre = (sv ^ keyRng.randint(0, MASK32)) >>> 0;
        const mask = (pre ^ sv) >>> 0;
        terms.push(emitXor(pre, mask));
      } else {
        const prevSv = localPool.get(i - 1) ?? 0;
        const delta = (sv - prevSv) >>> 0;
        localPool.set(i, sv);
        terms.push(`(${delta}+${prevSv})%4294967296`);
      }
    }

    let combine;
    if (useXorTerms) {
      combine = terms[0];
      for (let i = 1; i < terms.length; i++) combine = emitXor(combine, terms[i]);
    } else {
      combine = `(${terms.join('+')})%4294967296`;
    }
    return [decls.join(''), combine];
  }

  function makeDecoy() {
    const never = keyRng.randint(1, MASK32 - 1);
    const guard = (never + 1) >>> 0;
    let first;
    if (keyRng.random() < 0.35) {
      const salt = keyRng.randint(0, MASK32);
      const targetVal = keyRng.randint(0, MASK32);
      const output = drvPredict(salt);
      const fixup = (targetVal - output) >>> 0;
      first = `(${drvV}(${salt})+${fixup})%4294967296`;
    } else {
      first = String(keyRng.randint(0, MASK32));
    }
    const second = String(keyRng.randint(0, MASK32));
    const daV = genName();
    const dbV = genName();
    const dsvV = genName();
    return (
      `do local ${daV}=${first} local ${dbV}=${second} ` +
      `local ${dsvV}=(${emitXor(daV, dbV)}+${never})%4294967296 ` +
      `if ${dsvV}==${guard} then error('',0) end end `
    );
  }

  const keyFieldExprs = [];
  const interleaved = [];
  for (const val of key.slice(0, -1)) {
    const nHere = keyRng.randint(0, 2);
    for (let i = 0; i < nHere; i++) interleaved.push(makeDecoy());
    const [decl, expr] = scatterValue(val);
    interleaved.push(decl);
    keyFieldExprs.push(expr);
  }

  function scatterValueStandalone(value) {
    const valU = value >>> 0;
    const nParts = keyRng.randint(4, 7);
    const useXorTerms = !isLua51 ? (keyRng.random() < 0.5) : false;
    const shares = [];
    for (let i = 0; i < nParts - 1; i++) shares.push(keyRng.randint(0, MASK32));
    if (useXorTerms) {
      let acc = 0;
      for (const s of shares) acc = (acc ^ s) >>> 0;
      shares.push((acc ^ valU) >>> 0);
    } else {
      let acc = 0;
      for (const s of shares) acc = (acc + s) >>> 0;
      shares.push((valU - acc) >>> 0);
    }
    keyRng.shuffle(shares);

    const names = shares.map(() => genName());
    const decls = [];
    for (let i = 0; i < shares.length; i++) {
      const nm = names[i];
      const sv = shares[i] >>> 0;
      const mode = !isLua51 ? keyRng.randint(0, 1) : 0;
      if (mode === 0) {
        decls.push(`local ${nm}=${sv} `);
      } else {
        const pre = (sv ^ keyRng.randint(0, MASK32)) >>> 0;
        const mask = (pre ^ sv) >>> 0;
        if (isNativeOps) decls.push(`local ${nm}=((${pre})~(${mask})) `);
        else if (isLuajit) decls.push(`local ${nm}=bit.bxor(${pre},${mask}) `);
        else decls.push(`local ${nm}=bit32.bxor(${pre},${mask}) `);
      }
    }

    let combine;
    if (useXorTerms) {
      combine = names[0];
      for (const nm of names.slice(1)) {
        if (isNativeOps) combine = `((${combine})~(${nm}))`;
        else if (isLuajit) combine = `bit.bxor(${combine},${nm})`;
        else combine = `bit32.bxor(${combine},${nm})`;
      }
    } else {
      combine = `(${names.join('+')})%4294967296`;
    }
    return [decls.join(''), combine];
  }

  function buildBootChunk(val) {
    const [bDecl, bExpr] = scatterValueStandalone(val);
    const bSrc = `${bDecl}return ${bExpr}`;
    const s0 = keyRng.randint(0, 255);
    const p0 = keyRng.randint(0, 255);
    const cipherBytes = [];
    let bst = s0;
    let bpv = p0;
    const rawBytes = Buffer.from(bSrc, 'utf8');
    for (let i = 0; i < rawBytes.length; i++) {
      const bb = rawBytes[i];
      bst = (bst * 1103515245 + 12345) % 256;
      const bmask = (bst ^ ((bpv * 31) % 256)) % 256;
      cipherBytes.push((bb ^ bmask) % 256);
      bpv = bb;
    }
    const cipherLit = cipherBytes.join(',');
    const lsV = genName(), bufV = genName(), iV = genName(), fnV = genName(), errV = genName();
    const bytesV = genName(), stvV = genName(), pvV = genName(), maskV = genName(), rvV = genName();
    const dokV = genName(), dsrcV = genName(), resV = genName();
    if (useLoadstring) {
      const loader = (
        `local ${lsV}=${loaderExpr()} ` +
        `if type(${lsV})~='function' then error('',0) end ` +
        `if (islclosure and islclosure(${lsV})) or (is_synapse_function and is_synapse_function(${lsV})) then error('',0) end ` +
        `if debug and debug.info then local ${dokV},${dsrcV}=pcall(debug.info,${lsV},'s') if not ${dokV} or ${dsrcV}~='[C]' then error('',0) end end ` +
        `local ${bytesV}={${cipherLit}} ` +
        `local ${bufV}={} ` +
        `local ${stvV}=${s0} ` +
        `local ${pvV}=${p0} ` +
        `for ${iV}=1,#${bytesV},1 do ` +
        `${stvV}=(${stvV}*1103515245+12345)%256 ` +
        `local ${maskV}=${emitXor(stvV, `(${pvV}*31)%256`)}%256 ` +
        `local ${rvV}=${emitXor(`${bytesV}[${iV}]`, maskV)}%256 ` +
        `${bufV}[${iV}]=${sc}(${rvV}) ` +
        `${pvV}=${rvV} ` +
        `end ` +
        `local ${fnV},${errV}=${lsV}(table.concat(${bufV})) ` +
        `${bytesV}=nil ${bufV}=nil ` +
        `if not ${fnV} then error(${errV} or '',0) end `
      );
      return [loader, `local ${resV}=${fnV}() `, resV];
    }
    return ['', `local ${resV} do ${bDecl}${resV}=${bExpr} end `, resV];
  }

  const [bootLoader, bootCall, bootResultV] = buildBootChunk(key[key.length - 1]);
  if (detectVar) {
    keyFieldExprs.push(`((${bootResultV})+((${detectVar}) and 2654435761 or 0))%4294967296`);
  } else {
    keyFieldExprs.push(bootResultV);
  }
  const nTrailing = keyRng.randint(2, 6);
  for (let i = 0; i < nTrailing; i++) interleaved.push(makeDecoy());
  const keyFieldDecls = interleaved.join('');
  const keyTableDecl = `local ${keyV}={${keyFieldExprs.join(',')}} `;

  let nbDeclBody, nbExpr, envBindLua;
  if (target === 'roblox') {
    const envA0 = keyRng.randint(0x10000000, 0xFFFFFFFF);
    const envMul = keyRng.randrange(0x10001, 0x1FFFFF, 2);
    const envRot = keyRng.randint(3, 29);
    const preTs = keyRng.randint(1400000000, 1900000000);
    const preDt = new Date(preTs * 1000);
    const preYmd = preDt.getUTCFullYear() * 10000 + (preDt.getUTCMonth() + 1) * 100 + preDt.getUTCDate();
    const preBits = keyRng.randint(1, 31);
    const preLz = keyRng.randint(1, 20);
    const preClzIn = ((1 << (31 - preLz)) | keyRng.randint(0, (1 << (31 - preLz)) - 1)) >>> 0;
    const edV = genName(), edMV = genName(), edRV = genName(), edBV = genName();
    const edCfV = genName(), edUtcV = genName(), edCntV = genName();
    const preChecks = [
      [-217950, `${edMV}(math.round(math.noise(1.234,5.678,9.012)*1000000)) `],
      [638848, `${edMV}(${edRV}:NextInteger(1,1000000)) `],
      [5, `${edMV}(vector.magnitude(vector.create(3,4,0))) `],
      [preLz, `${edMV}(bit32.countlz(0x${preClzIn.toString(16)})) `],
      [26910, `${edMV}(math.round(PhysicalProperties.new(Enum.Material.Granite).Density*10000)) `],
      [preYmd, `${edMV}(${edUtcV}.Year*10000+${edUtcV}.Month*100+${edUtcV}.Day) `],
      [36423, `${edMV}(math.round(${edCfV}[4]*100000)) `],
      [preBits, `${edMV}(buffer.readbits(${edBV},0,5)) `],
    ];
    keyRng.shuffle(preChecks);
    let pyEd = envA0 >>> 0;
    for (const [ev] of preChecks) {
      const en = ev >>> 0;
      pyEd = (pyEd ^ en) >>> 0;
      pyEd = ((pyEd << envRot) | (pyEd >>> (32 - envRot))) >>> 0;
      pyEd = Math.imul(pyEd, envMul) >>> 0;
    }
    [nbDeclBody, nbExpr] = scatterValue((nonceBase ^ pyEd) >>> 0);
    const preCallsLua = preChecks.map(([, stmt]) => stmt).join('');
    const maskedA0 = ((envA0 ^ 0x5A3C9617) >>> 0).toString(16);
    envBindLua = (
      `do local ${edV}=bit32.bxor(0x${maskedA0},0x5A3C9617) ` +
      `local function ${edMV}(v) local n=math.floor(v)%4294967296 ` +
      `local x=bit32.lrotate(bit32.bxor(${edV},n),${envRot}) ` +
      `local xl=bit32.band(x,0xFFFF) local xh=bit32.rshift(x,16) ` +
      `${edV}=((xl*${envMul})+(((xh*${envMul})%65536)*65536))%4294967296 end ` +
      `local ${edRV}=Random.new(133742) ` +
      `local ${edBV}=buffer.create(4) buffer.writebits(${edBV},0,5,${preBits}) ` +
      `local ${edCfV}={CFrame.fromAxisAngle(Vector3.new(1,2,3).Unit,1.25):GetComponents()} ` +
      `local ${edUtcV}=DateTime.fromUnixTimestamp(${preTs}):ToUniversalTime() ` +
      `local ${edCntV}=0 ${edCntV}+=1 ` +
      `${preCallsLua}` +
      `${nbV}=bit32.bxor(${nbV},${edV}) end `
    );
  } else {
    [nbDeclBody, nbExpr] = scatterValue(nonceBase);
    envBindLua = '';
  }
  const nbDecl = `${nbDeclBody}local ${nbV}=${nbExpr} `;

  let macBytesV, macFieldDecls, macBootLoader, macBootCall, macWordsTableDecl, macBytesBuild, macVerifyV, macVerifyCode;
  if (noHmac) {
    macBytesV = '';
    macFieldDecls = '';
    macBootLoader = '';
    macBootCall = '';
    macWordsTableDecl = '';
    macBytesBuild = '';
    const macTagParamV = genName(), macArrParamV = genName();
    macVerifyV = genName();
    macVerifyCode = `local function ${macVerifyV}(${macTagParamV},${macArrParamV}) return ${macArrParamV} end `;
  } else {
    const macKeyBytes = seeds.MACKEY;
    const macWords = [];
    for (let i = 0; i < 32; i += 4) macWords.push(macKeyBytes.readUInt32BE(i));

    const macInterleaved = [];
    const macFieldExprs = [];
    for (const val of macWords.slice(0, -1)) {
      const nHere = keyRng.randint(0, 2);
      for (let i = 0; i < nHere; i++) macInterleaved.push(makeDecoy());
      const [decl, expr] = scatterValue(val);
      macInterleaved.push(decl);
      macFieldExprs.push(expr);
    }

    let macBootResultV;
    [macBootLoader, macBootCall, macBootResultV] = buildBootChunk(macWords[macWords.length - 1]);
    if (detectVar) {
      macFieldExprs.push(`((${macBootResultV})+((${detectVar}) and 1797285236 or 0))%4294967296`);
    } else {
      macFieldExprs.push(macBootResultV);
    }
    const nTrailingMac = keyRng.randint(2, 6);
    for (let i = 0; i < nTrailingMac; i++) macInterleaved.push(makeDecoy());
    macFieldDecls = macInterleaved.join('');

    const macWordsV = genName();
    macWordsTableDecl = `local ${macWordsV}={${macFieldExprs.join(',')}} `;

    macBytesV = genName();
    const macBiV = genName(), macBwV = genName();
    macBytesBuild = (
      `local ${macBytesV}={} ` +
      `for ${macBiV}=1,8,1 do ` +
      `local ${macBwV}=${macWordsV}[${macBiV}] ` +
      `${macBytesV}[(${macBiV}-1)*4+1]=math.floor(${macBwV}/16777216)%256 ` +
      `${macBytesV}[(${macBiV}-1)*4+2]=math.floor(${macBwV}/65536)%256 ` +
      `${macBytesV}[(${macBiV}-1)*4+3]=math.floor(${macBwV}/256)%256 ` +
      `${macBytesV}[(${macBiV}-1)*4+4]=${macBwV}%256 ` +
      `end ` +
      `${macWordsV}=nil `
    );

    const macTagParamV = genName(), macArrParamV = genName(), macOutParamV = genName();
    const macGotV = genName(), macOkV = genName(), macJV = genName(), macPosV = genName();
    const macSalt1 = keyRng.randint(0, MASK32);
    const macSalt2 = keyRng.randint(0, MASK32);
    macVerifyV = genName();
    macVerifyCode = (
      `local function ${macVerifyV}(${macTagParamV},${macArrParamV},${macOutParamV}) ` +
      `local ${macGotV}=${hmacFnV}(${macBytesV},${macArrParamV}) ` +
      `if ${macOutParamV} then ${macGotV}=${hmacFnV}(${macGotV},${macOutParamV}) end ` +
      `local ${macOkV}=true ` +
      `for ${macJV}=1,32 do if ${macGotV}[${macJV}]~=${macTagParamV}[${macJV}] then ${macOkV}=false end end ` +
      `if not ${macOkV} then ` +
      `local ${macPosV}=(${drvV}(${macSalt1})%#${macArrParamV})+1 ` +
      `${macArrParamV}[${macPosV}]=(${macArrParamV}[${macPosV}]+${drvV}(${macSalt2}))%256 ` +
      `end ` +
      `return ${macArrParamV} end `
    );
  }

  let xorbCode, qrCode, g3Code;
  if (isNativeOps) {
    xorbCode = `local function ${xorbV}(${parA},${parB}) return ((${parA})~(${parB})) end `;
    qrCode = (
      `local function ${qrV}(${stV},${parA},${parB},${parC},${parD}) ` +
      `${stV}[${parA}]=(${stV}[${parA}]+${stV}[${parB}])&4294967295 ` +
      `local x1=${stV}[${parD}]~${stV}[${parA}] ` +
      `${stV}[${parD}]=((x1<<${rot1})|((x1&4294967295)>>(32-${rot1})))&4294967295 ` +
      `${stV}[${parC}]=(${stV}[${parC}]+${stV}[${parD}])&4294967295 ` +
      `local x2=${stV}[${parB}]~${stV}[${parC}] ` +
      `${stV}[${parB}]=((x2<<${rot2})|((x2&4294967295)>>(32-${rot2})))&4294967295 ` +
      `${stV}[${parA}]=(${stV}[${parA}]+${stV}[${parB}])&4294967295 ` +
      `local x3=${stV}[${parD}]~${stV}[${parA}] ` +
      `${stV}[${parD}]=((x3<<${rot3})|((x3&4294967295)>>(32-${rot3})))&4294967295 ` +
      `${stV}[${parC}]=(${stV}[${parC}]+${stV}[${parD}])&4294967295 ` +
      `local x4=${stV}[${parB}]~${stV}[${parC}] ` +
      `${stV}[${parB}]=((x4<<${rot4})|((x4&4294967295)>>(32-${rot4})))&4294967295 ` +
      `end `
    );
    g3Code = (
      `local function ${g3}(${parGa}) ` +
      `if type(${parGa})~='string' then return nil end ` +
      `local ${alV}=#${parGa} ` +
      `local ${hhV}=0 local ${llV}=0 local ${kkV}=-1 ` +
      `local ${ig3V}={} ` +
      `for ${iwV}=1,${alV},1 do ` +
      `local ${ccV}=${RAV}[${sb}(${parGa},${iwV})] ` +
      `if not ${ccV} then return nil end ` +
      `${ccV}=${ccV}-1 ` +
      `if ${kkV}<0 then ${kkV}=${ccV} else ` +
      `${kkV}=${kkV}+${ccV}*91 ` +
      `${hhV}=(${hhV}|((${kkV}<<${llV})&4294967295))&4294967295 ` +
      `if (${kkV}&8191)>88 then ${llV}=${llV}+13 else ${llV}=${llV}+14 end ` +
      `while ${llV}>=8 do ` +
      `${ig3V}[#${ig3V}+1]=${hhV}&255 ` +
      `${hhV}=(((${hhV}&4294967295)>>8)&4294967295) ` +
      `${llV}=${llV}-8 ` +
      `end ` +
      `${kkV}=-1 ` +
      `end end ` +
      `if ${kkV}>=0 then ${ig3V}[#${ig3V}+1]=(${hhV}|((${kkV}<<${llV})&4294967295))&255 end ` +
      `return ${ig3V} end `
    );
  } else if (isLuajit) {
    const bitlibV = genName();
    const bandV = genName(), bxorV = genName(), rolV = genName(), borV = genName(), lshiftV = genName(), rshiftV = genName();
    headerPrims += `local ${bitlibV}=bit local ${bandV},${borV},${bxorV},${rolV},${lshiftV},${rshiftV}=${bitlibV}.band,${bitlibV}.bor,${bitlibV}.bxor,${bitlibV}.rol,${bitlibV}.lshift,${bitlibV}.rshift `;
    xorbCode = `local function ${xorbV}(${parA},${parB}) return ${bxorV}(${parA},${parB})%4294967296 end `;
    qrCode = (
      `local function ${qrV}(${stV},${parA},${parB},${parC},${parD}) ` +
      `${stV}[${parA}]=(${stV}[${parA}]+${stV}[${parB}])%4294967296 ` +
      `${stV}[${parD}]=${rolV}(${bxorV}(${stV}[${parD}],${stV}[${parA}]),${rot1})%4294967296 ` +
      `${stV}[${parC}]=(${stV}[${parC}]+${stV}[${parD}])%4294967296 ` +
      `${stV}[${parB}]=${rolV}(${bxorV}(${stV}[${parB}],${stV}[${parC}]),${rot2})%4294967296 ` +
      `${stV}[${parA}]=(${stV}[${parA}]+${stV}[${parB}])%4294967296 ` +
      `${stV}[${parD}]=${rolV}(${bxorV}(${stV}[${parD}],${stV}[${parA}]),${rot3})%4294967296 ` +
      `${stV}[${parC}]=(${stV}[${parC}]+${stV}[${parD}])%4294967296 ` +
      `${stV}[${parB}]=${rolV}(${bxorV}(${stV}[${parB}],${stV}[${parC}]),${rot4})%4294967296 ` +
      `end `
    );
    g3Code = (
      `local function ${g3}(${parGa}) ` +
      `if type(${parGa})~='string' then return nil end ` +
      `local ${alV}=#${parGa} ` +
      `local ${hhV}=0 local ${llV}=0 local ${kkV}=-1 ` +
      `local ${ig3V}={} ` +
      `for ${iwV}=1,${alV},1 do ` +
      `local ${ccV}=${RAV}[${sb}(${parGa},${iwV})] ` +
      `if not ${ccV} then return nil end ` +
      `${ccV}=${ccV}-1 ` +
      `if ${kkV}<0 then ${kkV}=${ccV} else ` +
      `${kkV}=${kkV}+${ccV}*91 ` +
      `${hhV}=${borV}(${hhV},${lshiftV}(${kkV},${llV})) ` +
      `if ${bandV}(${kkV},8191)>88 then ${llV}=${llV}+13 else ${llV}=${llV}+14 end ` +
      `while ${llV}>=8 do ` +
      `${ig3V}[#${ig3V}+1]=${bandV}(${hhV},255) ` +
      `${hhV}=${rshiftV}(${hhV},8) ` +
      `${llV}=${llV}-8 ` +
      `end ` +
      `${kkV}=-1 ` +
      `end end ` +
      `if ${kkV}>=0 then ${ig3V}[#${ig3V}+1]=${bandV}(${borV}(${hhV},${lshiftV}(${kkV},${llV})),255) end ` +
      `return ${ig3V} end `
    );
  } else if (isLua51) {
    const bandV = genName(), bxorV = genName(), lrotV = genName(), borV = genName(), lshiftV = genName(), rshiftV = genName();
    headerPrims += (
      `local function ${bandV}(a,b) local r,m=0,1 a,b=a%4294967296,b%4294967296 while a>0 and b>0 do if a%2==1 and b%2==1 then r=r+m end a,b=math.floor(a/2),math.floor(b/2) m=m*2 end return r end ` +
      `local function ${borV}(a,b) local r,m=0,1 a,b=a%4294967296,b%4294967296 while a>0 or b>0 do if a%2==1 or b%2==1 then r=r+m end a,b=math.floor(a/2),math.floor(b/2) m=m*2 end return r end ` +
      `local function ${bxorV}(a,b) local r,m=0,1 a,b=a%4294967296,b%4294967296 while a>0 or b>0 do local ra,rb=a%2,b%2 if ra~=rb then r=r+m end a,b=math.floor(a/2),math.floor(b/2) m=m*2 end return r end ` +
      `local function ${lshiftV}(a,b) return ((a%4294967296)*(2^b))%4294967296 end ` +
      `local function ${rshiftV}(a,b) return math.floor((a%4294967296)/(2^b)) end ` +
      `local function ${lrotV}(a,n) n=n%32 if n==0 then return a%4294967296 end return ${borV}(${lshiftV}(a,n),${rshiftV}(a,32-n)) end `
    );
    xorbCode = `local function ${xorbV}(${parA},${parB}) return ${bxorV}(${parA},${parB})%4294967296 end `;
    qrCode = (
      `local function ${qrV}(${stV},${parA},${parB},${parC},${parD}) ` +
      `${stV}[${parA}]=(${stV}[${parA}]+${stV}[${parB}])%4294967296 ` +
      `${stV}[${parD}]=${lrotV}(${bxorV}(${stV}[${parD}],${stV}[${parA}]),${rot1}) ` +
      `${stV}[${parC}]=(${stV}[${parC}]+${stV}[${parD}])%4294967296 ` +
      `${stV}[${parB}]=${lrotV}(${bxorV}(${stV}[${parB}],${stV}[${parC}]),${rot2}) ` +
      `${stV}[${parA}]=(${stV}[${parA}]+${stV}[${parB}])%4294967296 ` +
      `${stV}[${parD}]=${lrotV}(${bxorV}(${stV}[${parD}],${stV}[${parA}]),${rot3}) ` +
      `${stV}[${parC}]=(${stV}[${parC}]+${stV}[${parD}])%4294967296 ` +
      `${stV}[${parB}]=${lrotV}(${bxorV}(${stV}[${parB}],${stV}[${parC}]),${rot4}) ` +
      `end `
    );
    g3Code = (
      `local function ${g3}(${parGa}) ` +
      `if type(${parGa})~='string' then return nil end ` +
      `local ${alV}=#${parGa} ` +
      `local ${hhV}=0 local ${llV}=0 local ${kkV}=-1 ` +
      `local ${ig3V}={} ` +
      `for ${iwV}=1,${alV},1 do ` +
      `local ${ccV}=${RAV}[${sb}(${parGa},${iwV})] ` +
      `if not ${ccV} then return nil end ` +
      `${ccV}=${ccV}-1 ` +
      `if ${kkV}<0 then ${kkV}=${ccV} else ` +
      `${kkV}=${kkV}+${ccV}*91 ` +
      `${hhV}=${borV}(${hhV},${lshiftV}(${kkV},${llV})) ` +
      `if ${bandV}(${kkV},8191)>88 then ${llV}=${llV}+13 else ${llV}=${llV}+14 end ` +
      `while ${llV}>=8 do ` +
      `${ig3V}[#${ig3V}+1]=${bandV}(${hhV},255) ` +
      `${hhV}=${rshiftV}(${hhV},8) ` +
      `${llV}=${llV}-8 ` +
      `end ` +
      `${kkV}=-1 ` +
      `end end ` +
      `if ${kkV}>=0 then ${ig3V}[#${ig3V}+1]=${bandV}(${borV}(${hhV},${lshiftV}(${kkV},${llV})),255) end ` +
      `return ${ig3V} end `
    );
  } else {
    xorbCode = `local function ${xorbV}(${parA},${parB}) return bit32.bxor(${parA},${parB}) end `;
    qrCode = (
      `local function ${qrV}(${stV},${parA},${parB},${parC},${parD}) ` +
      `${stV}[${parA}]=bit32.band(${stV}[${parA}]+${stV}[${parB}],0xFFFFFFFF) ` +
      `${stV}[${parD}]=bit32.lrotate(bit32.bxor(${stV}[${parD}],${stV}[${parA}]),${rot1}) ` +
      `${stV}[${parC}]=bit32.band(${stV}[${parC}]+${stV}[${parD}],0xFFFFFFFF) ` +
      `${stV}[${parB}]=bit32.lrotate(bit32.bxor(${stV}[${parB}],${stV}[${parC}]),${rot2}) ` +
      `${stV}[${parA}]=bit32.band(${stV}[${parA}]+${stV}[${parB}],0xFFFFFFFF) ` +
      `${stV}[${parD}]=bit32.lrotate(bit32.bxor(${stV}[${parD}],${stV}[${parA}]),${rot3}) ` +
      `${stV}[${parC}]=bit32.band(${stV}[${parC}]+${stV}[${parD}],0xFFFFFFFF) ` +
      `${stV}[${parB}]=bit32.lrotate(bit32.bxor(${stV}[${parB}],${stV}[${parC}]),${rot4}) ` +
      `end `
    );
    g3Code = (
      `local function ${g3}(${parGa}) ` +
      `if type(${parGa})~='string' then return nil end ` +
      `local ${alV}=#${parGa} ` +
      `local ${hhV}=0 local ${llV}=0 local ${kkV}=-1 ` +
      `local ${ig3V}={} ` +
      `for ${iwV}=1,${alV},1 do ` +
      `local ${ccV}=${RAV}[${sb}(${parGa},${iwV})] ` +
      `if not ${ccV} then return nil end ` +
      `${ccV}=${ccV}-1 ` +
      `if ${kkV}<0 then ${kkV}=${ccV} else ` +
      `${kkV}=${kkV}+${ccV}*91 ` +
      `${hhV}=bit32.bor(${hhV},bit32.lshift(${kkV},${llV})) ` +
      `if bit32.band(${kkV},8191)>88 then ${llV}=${llV}+13 else ${llV}=${llV}+14 end ` +
      `while ${llV}>=8 do ` +
      `${ig3V}[#${ig3V}+1]=bit32.band(${hhV},255) ` +
      `${hhV}=bit32.rshift(${hhV},8) ` +
      `${llV}=${llV}-8 ` +
      `end ` +
      `${kkV}=-1 ` +
      `end end ` +
      `if ${kkV}>=0 then ${ig3V}[#${ig3V}+1]=bit32.band(bit32.bor(${hhV},bit32.lshift(${kkV},${llV})),255) end ` +
      `return ${ig3V} end `
    );
  }

  const nc = seeds.NC ?? [3266489909, 2654435769];
  const asSeed = seeds.AS ?? 2779096485;

  const header = (
    `--[[\n` +
    `  Protected by Weak Obfuscator v${WEAK_VERSION}\n\n` +
    `${WEAK_REPO_URL}\n` +
    `]]\n` +
    `do ("Protected by Melotens Weak Obfuscator."):gsub(".+",function(${wmQV})${wmVar}=${wmQV} end) end ` +
    `return (function(...) return(function(${varQ},${varG},${varB},${varF},${varK},${varV}) ` +
    (detectVar ? `local ${detectVar}=false ` : '') +
    `${headerPrims}` +
    `${drvPrologue}` +
    `${keyFieldDecls}` +
    `local ${sc}=string.char ` +
    `${bootLoader}` +
    `${bootCall}` +
    `${keyTableDecl}` +
    `${nbDecl}` +
    `${envBindLua}` +
    `local ${floorV}=math.floor local ${sb}=string.byte local ${sc}=string.char ` +
    `${xorbCode}` +
    `${qrCode}` +
    `local function ${blkV}(${parCounter},${parN1},${parN2},${parN3}) ` +
    `local ${stV}={${c0},${c1},${c2},${c3},` +
    `${keyV}[1],${keyV}[2],${keyV}[3],${keyV}[4],${keyV}[5],${keyV}[6],${keyV}[7],${keyV}[8],` +
    `${parCounter},${parN1},${parN2},${parN3}} ` +
    `local ${wV}={} for ${iwV}=1,16,1 do ${wV}[${iwV}]=${stV}[${iwV}] end ` +
    `for ${luV}=1,${Math.floor(CHACHA_ROUNDS / 2)},1 do ` +
    `${qrV}(${wV},1,5,9,13) ${qrV}(${wV},2,6,10,14) ${qrV}(${wV},3,7,11,15) ${qrV}(${wV},4,8,12,16) ` +
    `${qrV}(${wV},1,6,11,16) ${qrV}(${wV},2,7,12,13) ${qrV}(${wV},3,8,9,14) ${qrV}(${wV},4,5,10,15) ` +
    `end ` +
    `local ${outwV}={} for ${ioutV}=1,16,1 do ${outwV}[${ioutV}]=(${wV}[${ioutV}]+${stV}[${ioutV}])%4294967296 end ` +
    `return ${outwV} end ` +
    `local function ${ksV}(${parN1},${parN2},${parOutlen}) ` +
    `local ${outksV}={} local ${cntV}=0 local ${posV}=0 ` +
    `while ${posV}<${parOutlen} do ` +
    `local ${wordsV}=${blkV}(${cntV},0,${parN1},${parN2}) ` +
    `for ${iksV}=1,16,1 do ` +
    `local ${wvV}=${wordsV}[${iksV}] ` +
    `${outksV}[${posV}+1]=${wvV}%256 ` +
    `${outksV}[${posV}+2]=${floorV}(${wvV}/256)%256 ` +
    `${outksV}[${posV}+3]=${floorV}(${wvV}/65536)%256 ` +
    `${outksV}[${posV}+4]=${floorV}(${wvV}/16777216)%256 ` +
    `${posV}=${posV}+4 ` +
    `if ${posV}>=${parOutlen} then break end ` +
    `end ` +
    `${cntV}=(${cntV}+1)%4294967296 ` +
    `end ` +
    `return ${outksV} end ` +
    `local function ${shuffleFn}() ` +
    `local ${ciV}={} for ${ishufV}=33,126,1 do if ${ishufV}~=34 and(${ishufV}~=39 and ${ishufV}~=92) then ${ciV}[#${ciV}+1]=string.char(${ishufV}) end end ` +
    `local ${anwV}=${blkV}(${asSeed},${nbV},${nc[0]},${nc[1]}) ` +
    `local ${kshV}=${ksV}(${anwV}[1],${anwV}[2],#${ciV}*4) ` +
    `for ${ishuf2V}=#${ciV},2,-1 do ` +
    `local ${baseV}=(${ishuf2V}-1)*4 ` +
    `local ${valvV}=${kshV}[${baseV}+1]+${kshV}[${baseV}+2]*256+${kshV}[${baseV}+3]*65536+${kshV}[${baseV}+4]*16777216 ` +
    `local ${jvV}=${valvV}%${ishuf2V}+1 ` +
    `${ciV}[${ishuf2V}],${ciV}[${jvV}]=${ciV}[${jvV}],${ciV}[${ishuf2V}] ` +
    `end ` +
    `return table.concat(${ciV}) end ` +
    `local ${alphaV}=${shuffleFn}() ` +
    `local ${NV}=#${alphaV} ` +
    `local ${RAV}={} ` +
    `for ${riV}=1,${NV},1 do ${RAV}[${sb}(${alphaV},${riV})]=${riV} end ` +
    `${g3Code}` +
    `${inflateSrc}` +
    `${hmacSrc}` +
    `${macFieldDecls}` +
    `${macBootLoader}` +
    `${macBootCall}` +
    `${macWordsTableDecl}` +
    `${macBytesBuild}` +
    `${macVerifyCode}` +
    `${varK}=function(${parKaA},${parKaB1},${parKaB2},${parKaB3},${parKaB4},${parKaD1},${parKaD2}) ` +
    `local ${ddV}=${g3}(${parKaA}) if not ${ddV} then return nil end ` +
    `local ${nwordsV}=${blkV}((${parKaB3}+${parKaB2}*1000003+${parKaD1}*7919+${parKaD2}*104729)%4294967296,${nbV},${nc[0]},${nc[1]}) ` +
    `local ${nloV}=${nwordsV}[1] local ${nhiV}=${nwordsV}[2] ` +
    `local ${kshV}=${ksV}(${nloV},${nhiV},#${ddV}) ` +
    `local ${ig3V}={} for ${iwV}=1,#${ddV},1 do ${ig3V}[${iwV}]=${xorbV}(${ddV}[${iwV}],${kshV}[${iwV}])%256 end ` +
    `local ${flagV}=${ig3V}[1] ` +
    `local ${bodyV}={} for ${biV}=2,#${ig3V},1 do ${bodyV}[${biV}-1]=${ig3V}[${biV}] end ` +
    `local ${decvV} if ${flagV}==1 then ${decvV}=${inflateFnV}(${bodyV}) else ${decvV}=${bodyV} end ` +
    `local ${charsV}={} for ${ci2V}=1,#${decvV},1 do ${charsV}[${ci2V}]=${sc}(${decvV}[${ci2V}]) end ` +
    `local ${valvV}=table.concat(${charsV}) local ${resultV} if ${parKaB1}==1 then ${resultV}=${valvV} elseif ${parKaB1}==2 then local ${nvV}=tonumber(${valvV}) ${resultV}=${nvV}==nil and 0 or ${nvV} elseif ${parKaB1}==3 then ${resultV}=${valvV}=='1' end return ${resultV} end `
  );

  return [header, {
    ks: ksV,
    xorb: xorbV,
    nb: nbV,
    sc,
    blk: blkV,
    inflate_tables: inflateTables,
    g3,
    key: keyV,
    hmac256: hmacFnV,
    mac_verify: macVerifyV,
    mac_bytes: macBytesV,
  }];
}

export function buildLuajitPolyfill() { return ''; }
export function buildLua51Polyfill() { return ''; }
export function buildLua52Polyfill() { return ''; }
export function buildLua53Polyfill() { return ''; }
export function buildLua54Polyfill() { return ''; }
export function buildLua55Polyfill() { return ''; }
export function buildFivemPolyfill() { return ''; }
export function buildGluaPolyfill() { return ''; }

export function buildVmDispatch(rng) {
  const ops = {
    add: ['s,m', 's+m'],
    sub: ['s,m', 's-m'],
    mul: ['s,m', 's*m'],
    div: ['s,m', 's/m'],
    mod: ['s,m', 's%m'],
    pow: ['s,m', 's^m'],
    unm: ['s', '-s'],
    len: ['s', '#s'],
    concat: ['s,m', 's..m'],
    eq: ['s,m', 's==m'],
    ne: ['s,m', 's~=m'],
    lt: ['s,m', 's<m'],
    le: ['s,m', 's<=m'],
    gt: ['s,m', 's>m'],
    ge: ['s,m', 's>=m'],
    not: ['s', 'not s'],
    index: ['s,m', 's[m]'],
    tostr: ['s', 'tostring(s) or s..""'],
    toadd0: ['s', 's+0'],
    isnan: ['s,m', 'm==m'],
    ternary: ['s,m', 's~=nil and s or m'],
  };

  const seenHashes = new Set();
  const allKeys = [];
  const hashes = {};
  const opOfEntries = [];
  let canaryAddHash = null;
  let canaryConcatHash = null;

  for (const [opName] of Object.entries(ops)) {
    const count = rng.randint(3, 8);
    for (let i = 0; i < count; i++) {
      let h = rng.randint(0x10000000, 0xFFFFFFFF);
      while (seenHashes.has(h)) h = rng.randint(0x10000000, 0xFFFFFFFF);
      seenHashes.add(h);
      allKeys.push(h);
      hashes[opName] = h;
      opOfEntries.push(`[${h}]='${opName}'`);
      if (opName === 'add') canaryAddHash = h;
      else if (opName === 'concat') canaryConcatHash = h;
    }
  }

  const expectedCount = allKeys.length;
  let expectedSum = 0;
  let expectedXor = 0;
  for (const k of allKeys) {
    expectedSum = (expectedSum + k) % 0x100000000;
    expectedXor = (expectedXor ^ k) >>> 0;
  }
  hashes.__meta__ = [expectedCount, expectedSum, expectedXor];

  rng.shuffle(opOfEntries);

  const opOfV = genName(), xorbV = genName(), mkV = genName(), proxyV = genName(), verifyV = genName();
  const opV = genName(), cntV = genName(), sumV = genName(), xorvV = genName(), kkV = genName();
  const fokV = genName(), h1okV = genName(), h1rV = genName(), h2okV = genName(), h2rV = genName();
  const xaV = genName(), xbV = genName(), xrV = genName(), xbitV = genName(), xdaV = genName(), xdbV = genName();

  const mkCases = [];
  for (const [opName, [params, expr]] of Object.entries(ops)) {
    const ps = genName();
    const pm = genName();
    const realParams = params === 's' ? ps : `${ps},${pm}`;
    let realExpr = expr.replace(/\bs\b/g, ps);
    if (params !== 's') realExpr = realExpr.replace(/\bm\b/g, pm);
    mkCases.push(`if ${opV}=='${opName}' then return function(${realParams}) return ${realExpr} end `);
  }
  const mkBody = mkCases.join('end ') + 'end ';

  const dispatchExpr = (
    `(function() ` +
    `local ${opOfV}={${opOfEntries.join(';')}} ` +
    `local function ${xorbV}(${xaV},${xbV}) ` +
    `local ${xrV},${xbitV}=0,1 ` +
    `while ${xaV}>0 or ${xbV}>0 do ` +
    `local ${xdaV},${xdbV}=${xaV}%2,${xbV}%2 ` +
    `if ${xdaV}~=${xdbV} then ${xrV}=${xrV}+${xbitV} end ` +
    `${xaV}=(${xaV}-${xdaV})/2 ${xbV}=(${xbV}-${xdbV})/2 ${xbitV}=${xbitV}*2 ` +
    `end ` +
    `return ${xrV} end ` +
    `local function ${mkV}(${opV}) ` +
    `${mkBody}` +
    `end ` +
    `local ${proxyV}=setmetatable({},{__index=function(_,${kkV}) ` +
    `local ${opV}=${opOfV}[${kkV}] ` +
    `if ${opV}==nil then return nil end ` +
    `return ${mkV}(${opV}) end}) ` +
    `local function ${verifyV}() ` +
    `local ${cntV},${sumV},${xorvV}=0,0,0 ` +
    `for ${kkV} in pairs(${opOfV}) do ` +
    `${cntV}=${cntV}+1 ` +
    `${sumV}=(${sumV}+${kkV})%4294967296 ` +
    `${xorvV}=${xorbV}(${xorvV},${kkV}) ` +
    `end ` +
    `local ${fokV}=true ` +
    `local ${h1okV},${h1rV}=pcall(function() return ${proxyV}[${canaryAddHash}](7,5) end) ` +
    `if not ${h1okV} or ${h1rV}~=12 then ${fokV}=false end ` +
    `local ${h2okV},${h2rV}=pcall(function() return ${proxyV}[${canaryConcatHash}]('ab','cd') end) ` +
    `if not ${h2okV} or ${h2rV}~='abcd' then ${fokV}=false end ` +
    `return ${cntV},${sumV},${xorvV},${fokV} end ` +
    `return ${proxyV},${verifyV} ` +
    `end)()`
  );
  return [dispatchExpr, hashes];
}
