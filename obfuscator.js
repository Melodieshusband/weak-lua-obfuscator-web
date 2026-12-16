import { Buf as Buffer } from './compat.js';
import { createRng, randbelow, randint } from './rng.js';
import {
    makeSeeds,
    encodeString,
    encryptBytes,
    hmacSha256,
    buildAlphabet,
    base91Encode,
} from './crypto.js';
import {
    resetNames,
    genName,
    loaderExpr,
    buildRuntimeHeader,
    buildVmDispatch,
    buildAntiTamper,
    buildRuntimeFooter,
    deflateTablesBlob,
    buildLuajitPolyfill,
    buildLua51Polyfill,
    buildLua52Polyfill,
    buildLua53Polyfill,
    buildLua54Polyfill,
    buildLua55Polyfill,
    buildFivemPolyfill,
    buildGluaPolyfill,
} from './codegen.js';
import { tryCompileVm, bytecodeToLua, bytecodeToLuaLegacy } from './vm.js';
import { foldStrings } from './string_fold.js';
import { foldNumbers } from './number_fold.js';
import { flattenSource as astFlattenSource } from './ast_cff.js';

export const MIN_CHUNKS = 3;
export const MAX_CHUNKS = 7;

export function splitSource(source, n) {
    const size = Math.max(1, Math.floor(source.length / n));
    const chunks = [];
    for (let i = 0; i < n; i++) {
        const start = i * size;
        const end = i < n - 1 ? start + size : source.length;
        const part = source.slice(start, end);
        if (part.length > 0) {
            chunks.push(part);
        }
    }
    return chunks;
}

function genWmSuffix() {
    let s = String(randint(1, 9));
    for (let i = 0; i < 18; i++) {
        s += String(randbelow(10));
    }
    return s;
}

export class Obfuscator {
    constructor(source, watermark = 'Weak_Obfuscator') {
        this.source = source;
        this.watermark = watermark;
        this.seeds = makeSeeds();
        this.call_counter = 0;
        this.rng = createRng();
        resetNames();

        this.var_V = genName();
        this.var_k = genName();
        this.var_f = genName();
        this.var_B = genName();
        this.var_n = genName();
        this.var_Q = genName();
        this.var_G = genName();
        this.var_y = genName();
        this.var_o = genName();
        this.var_S = genName();
        this.var_e = genName();
        this.var_z = genName();
        this.var_h = genName();
        this.var_r = genName();

        this.wm_var = `_WO_${genWmSuffix()}`;
    }

    nextCallId() {
        this.call_counter += 1;
        return this.call_counter;
    }

    genSalt() {
        return [
            this.rng.randint(100000, 0x7FFFFFFF),
            this.rng.randint(100000, 0x7FFFFFFF),
            this.rng.randint(100000, 0x7FFFFFFF),
        ];
    }

    encode(text) {
        let callId = this.nextCallId();
        let [s0, s2, s3] = this.genSalt();
        let encoded = encodeString(text, callId, this.seeds, true, [s0, s2, s3]);
        if (encoded === null) {
            callId = this.nextCallId();
            [s0, s2, s3] = this.genSalt();
            encoded = encodeString(text, callId, this.seeds, true, [s0, s2, s3]);
        }
        return [encoded, callId, s0, s2, s3];
    }

    kCall(text, retType = 1) {
        const [encoded, callId, s0, s2, s3] = this.encode(text);
        return `${this.var_k}("${encoded}",${retType},${s0},${callId},${callId},${s2},${s3})`;
    }

    kCallUncompressed(text, retType = 1) {
        let callId = this.nextCallId();
        let [s0, s2, s3] = this.genSalt();
        let encoded = encodeString(text, callId, this.seeds, false, [s0, s2, s3]);
        if (encoded === null) {
            callId = this.nextCallId();
            [s0, s2, s3] = this.genSalt();
            encoded = encodeString(text, callId, this.seeds, false, [s0, s2, s3]);
        }
        return `${this.var_k}("${encoded}",${retType},${s0},${callId},${callId},${s2},${s3})`;
    }

    buildChunkLoader(chunks, resultVar) {
        const rng = this.rng;

        const bufVar = genName();
        const fnVar = genName();
        const okVar = genName();
        const erVar = genName();
        const lsVar = genName();
        const pkVar = genName();

        const encodedChunks = [];
        for (const chunk of chunks) {
            let cid = this.nextCallId();
            let csalt = this.genSalt();
            let enc = encodeString(chunk, cid, this.seeds, true, csalt);
            if (enc === null) {
                cid = this.nextCallId();
                csalt = this.genSalt();
                enc = encodeString(chunk, cid, this.seeds, true, csalt);
            }
            encodedChunks.push([enc, cid, csalt]);
        }

        const lines = [];
        const canary = rng.randint(1000000, 9999999);
        const cFn = genName();
        const cOk = genName();
        const cBad = genName();
        lines.push(`local ${lsVar}=${loaderExpr()} `);
        lines.push(`if type(${lsVar})~='function' then error('',0) end `);
        lines.push(`if (islclosure and islclosure(${lsVar})) or (is_synapse_function and is_synapse_function(${lsVar})) then error('',0) end `);
        lines.push(`local ${cOk},${cFn}=pcall(${lsVar},'return ${canary}') `);
        lines.push(`if not ${cOk} or type(${cFn})~='function' or ${cFn}()~=${canary} then error('',0) end `);
        lines.push(`local _,${cBad}=pcall(${lsVar},'return (') `);
        lines.push(`if ${cBad}~=nil then error('',0) end `);
        lines.push(`local ${bufVar}='' `);

        for (const [enc, cid, csalt] of encodedChunks) {
            const dv = genName();
            const [s0, s2, s3] = csalt;
            lines.push(
                `do ` +
                `local ${dv}=${this.var_k}("${enc}",1,${s0},${cid},${cid},${s2},${s3}) ` +
                `if type(${dv})=='string' then ${bufVar}=${bufVar}..${dv} end ` +
                `end `
            );
        }

        const envVar = genName();
        const wrapVar = genName();
        const knVar = genName();
        const varK = this.var_k;
        lines.push(
            `local ${envVar}=setmetatable({},{__index=(getfenv and getfenv(0)) or _ENV or {}}) ` +
            `do local ${knVar}=${this.kCall(this.var_k, 1)} if type(${knVar})=='string' then ${envVar}[${knVar}]=${varK} end end ` +
            `local ${wrapVar}='return (function(...)' .. ${bufVar} .. ' end)(...)' ` +
            `local ${fnVar},${erVar} ` +
            `if setfenv then ${fnVar},${erVar}=${lsVar}(${wrapVar}) if ${fnVar} then setfenv(${fnVar},${envVar}) end ` +
            `else ${fnVar},${erVar}=${lsVar}(${wrapVar},nil,'t',${envVar}) end ` +
            `${bufVar}=nil ${wrapVar}=nil ` +
            `if not ${fnVar} then error(${erVar} or '',0) end ` +
            `local ${pkVar}={pcall(${fnVar})} ` +
            `local ${okVar}=${pkVar}[1] ` +
            `if not ${okVar} then error(${pkVar}[2] or '',0) end ` +
            `${resultVar}=${pkVar} `
        );

        return lines.join('');
    }

    buildHiddenChunk(luaSource, envNames = null) {
        const lsV = genName();
        const envV = genName();
        const fnV = genName();
        const erV = genName();
        const lines = [];
        lines.push(`local ${lsV}=${loaderExpr()} `);
        lines.push(`if type(${lsV})~='function' then error('',0) end `);
        lines.push(`if (islclosure and islclosure(${lsV})) or (is_synapse_function and is_synapse_function(${lsV})) then error('',0) end `);
        lines.push(`local ${envV}=setmetatable({},{__index=(getfenv and getfenv(0)) or _ENV or {}}) `);
        for (const realName of (envNames || [])) {
            const knV = genName();
            lines.push(
                `do local ${knV}=${this.kCall(realName, 1)} ` +
                `${envV}[${knV}]=${realName} end `
            );
        }
        lines.push(
            `local ${fnV},${erV} ` +
            `if setfenv then ${fnV},${erV}=${lsV}(${this.kCall(luaSource, 1)}) if ${fnV} then setfenv(${fnV},${envV}) end ` +
            `else ${fnV},${erV}=${lsV}(${this.kCall(luaSource, 1)},nil,'t',${envV}) end ` +
            `if not ${fnV} then error(${erV} or '',0) end `
        );
        return [lines.join(''), fnV];
    }

    buildVmDataExpr(bytecode, prims, atBinding = null, atMeta = null) {
        const cid = this.nextCallId();
        let vmSeeds;
        if (atBinding && atMeta && Object.prototype.hasOwnProperty.call(atMeta, 'out1')) {
            const out1Val = atMeta.out1 >>> 0;
            const out2Val = atMeta.out2 >>> 0;
            vmSeeds = {
                ...this.seeds,
                KEY: this.seeds.KEY.map((w, i) => ((w ^ (i % 2 === 0 ? out1Val : out2Val)) >>> 0)),
                MACKEY: Buffer.from(
                    Array.from(this.seeds.MACKEY, (b, i) => b ^ (((i % 2 === 0 ? out1Val : out2Val) >>> ((i % 4) * 8)) & 0xFF))
                ),
            };
        } else {
            vmSeeds = this.seeds;
        }

        const enc = encryptBytes(bytecode, cid, vmSeeds);
        const alphabet = buildAlphabet(
            this.seeds.KEY,
            this.seeds.NONCE_BASE,
            this.seeds.CC,
            this.seeds.ROT,
            this.seeds.NC || [0xC2B2AE35, 0x9E3779B9],
            this.seeds.AS !== undefined ? this.seeds.AS : 0xA5A5A5A5
        );
        const b91 = base91Encode(enc, alphabet);
        const arrV = genName();
        const outV = genName();
        const iV = genName();
        const nwV = genName();
        const ksV = prims.ks;
        const xorbV = prims.xorb;
        const blkV = prims.blk;
        const nbV = prims.nb;
        const g3V = prims.g3;
        const verifyV = prims.mac_verify;

        const macKey = vmSeeds.MACKEY;
        const tag = hmacSha256(macKey, enc);

        const expV = genName();
        let tagLit;
        let outBytesDecl;
        let verifyCall;
        let cidExpr;

        if (atBinding && atMeta && Object.prototype.hasOwnProperty.call(atMeta, 'out1')) {
            const [atOut1V, atOut2V] = atBinding;
            const out1Val = atMeta.out1 >>> 0;
            const out2Val = atMeta.out2 >>> 0;
            const maskedCid = ((cid >>> 0) ^ out1Val) >>> 0;
            const commitMsg = Buffer.allocUnsafe(8);
            commitMsg.writeUInt32LE(out1Val, 0);
            commitMsg.writeUInt32LE(out2Val, 4);
            const commitTag = hmacSha256(tag, commitMsg);
            tagLit = `{${Array.from(commitTag).join(',')}}`;
            const obV = genName();
            outBytesDecl =
                `local ${obV}={bit32.extract(${atOut1V},0,8),bit32.extract(${atOut1V},8,8),bit32.extract(${atOut1V},16,8),bit32.extract(${atOut1V},24,8),` +
                `bit32.extract(${atOut2V},0,8),bit32.extract(${atOut2V},8,8),bit32.extract(${atOut2V},16,8),bit32.extract(${atOut2V},24,8)} `;
            verifyCall = `${arrV}=${verifyV}(${expV},${arrV},${obV}) `;
            cidExpr = `bit32.bxor(${maskedCid},${atOut1V})%4294967296`;
        } else {
            tagLit = `{${Array.from(tag).join(',')}}`;
            outBytesDecl = '';
            verifyCall = `${arrV}=${verifyV}(${expV},${arrV}) `;
            cidExpr = `${cid}%4294967296`;
        }

        const [nc0, nc1] = this.seeds.NC || [3266489909, 2654435769];
        const expr =
            `(function() local ${arrV}=${g3V}("${b91}") ` +
            `local ${expV}=${tagLit} ` +
            `${outBytesDecl}` +
            `${verifyCall}` +
            `local ${nwV}=${blkV}(${cidExpr},${nbV},${nc0},${nc1}) ` +
            `local ${outV}=${ksV}(${nwV}[1],${nwV}[2],#${arrV}) ` +
            `for ${iV}=1,#${arrV} do ${arrV}[${iV}]=${xorbV}(${arrV}[${iV}],${outV}[${iV}]) end ` +
            `return ${arrV} end)()`;
        return expr;
    }

    obfuscate({
        forceVm = false,
        forceFold = false,
        antiTamperLevel = 'full',
        hideVmSource = false,
        atVersion = 'v3',
        atTarget = 'luau',
        cffMode = 'full',
        noHmac = false,
    } = {}) {
        const source = this.source;
        const rng = this.rng;

        let useVm = false;
        let bytecode = null;
        let opmap = null;
        let bcFormat = null;

        if (forceFold) {
            useVm = false;
        } else {
            const bytecodeResult = tryCompileVm(source, rng, false, atTarget, cffMode);
            if (bytecodeResult !== null) {
                [bytecode, opmap, bcFormat] = bytecodeResult;
                useVm = true;
            } else {
                if (forceVm) {
                    throw new Error('--vm Error');
                }
                useVm = false;
            }
        }

        const detectVar = genName();

        let [header, prims] = buildRuntimeHeader(
            this.seeds,
            this.var_k,
            this.var_Q,
            this.var_G,
            this.var_B,
            this.var_f,
            this.var_V,
            this.wm_var,
            atTarget,
            noHmac,
            detectVar,
            hideVmSource
        );

        if (atTarget === 'luajit') {
            header = buildLuajitPolyfill() + header;
        } else if (atTarget === 'lua51') {
            header = buildLua51Polyfill() + header;
        } else if (atTarget === 'lua52') {
            header = buildLua52Polyfill() + header;
        } else if (atTarget === 'lua53') {
            header = buildLua53Polyfill() + header;
        } else if (atTarget === 'lua54') {
            header = buildLua54Polyfill() + header;
        } else if (atTarget === 'lua55') {
            header = buildLua55Polyfill() + header;
        } else if (atTarget === 'fivem') {
            header = buildFivemPolyfill() + header;
        } else if (atTarget === 'glua') {
            header = buildGluaPolyfill() + header;
        }

        const it = prims.inflate_tables;
        const tablesBlob = deflateTablesBlob();
        const tablesExpr = this.kCallUncompressed(tablesBlob);
        const tablesParsedV = genName();
        header +=
            `local ${tablesParsedV}=${it.parsetables}(${tablesExpr}) ` +
            `${it.lenbase}=${tablesParsedV}[1] ` +
            `${it.lenextra}=${tablesParsedV}[2] ` +
            `${it.distbase}=${tablesParsedV}[3] ` +
            `${it.distextra}=${tablesParsedV}[4] ` +
            `${it.clenorder}=${tablesParsedV}[5] `;

        if (!noHmac && antiTamperLevel !== 'none') {
            const tblBytes = [];
            for (const sub of tablesBlob.split(';')) {
                for (const x of sub.split(',')) {
                    if (x !== '') {
                        tblBytes.push(Number.parseInt(x, 10) & 0xFF);
                    }
                }
            }
            const tblRaw = Buffer.from(tblBytes);
            const tblTag = hmacSha256(this.seeds.MACKEY, tblRaw);
            const tblTagLit = `{${Array.from(tblTag).join(',')}}`;
            const tbV = genName();
            const tTiV = genName();
            const tJV = genName();
            const tGotV = genName();
            const tExpV = genName();
            const macBName = prims.mac_bytes;
            const hmacFn = prims.hmac256;
            header +=
                `do local ${tbV}={} ` +
                `for ${tTiV}=1,5 do for ${tJV}=1,#${tablesParsedV}[${tTiV}] do ${tbV}[#${tbV}+1]=${tablesParsedV}[${tTiV}][${tJV}]%256 end end ` +
                `local ${tGotV}=${hmacFn}(${macBName},${tbV}) local ${tExpV}=${tblTagLit} ` +
                `for ${tJV}=1,32 do if ${tGotV}[${tJV}]~=${tExpV}[${tJV}] then ${detectVar}=true error('',0) end end end `;
        }

        const [dispatchExpr, hashes] = buildVmDispatch(rng);
        const [expectedCount, expectedSum, expectedXor] = hashes.__meta__ || [0, 0, 0];
        const verifyFnV = genName();
        let dispatchTable;
        if (hideVmSource) {
            const [dispatchLoader, dispatchFnV] = this.buildHiddenChunk(`return ${dispatchExpr}`);
            dispatchTable = `${dispatchLoader}local ${this.var_V},${verifyFnV}=${dispatchFnV}() `;
        } else {
            dispatchTable = `local ${this.var_V},${verifyFnV}=(function() return ${dispatchExpr} end)() `;
        }

        if (antiTamperLevel !== 'none' && expectedCount > 0) {
            const chkCntV = genName();
            const chkSumV = genName();
            const chkXorV = genName();
            const chkOkV = genName();
            const snapV = genName();
            let dispHmacCode = '';
            if (!noHmac) {
                const dispRaw = Buffer.allocUnsafe(12);
                dispRaw.writeUInt32LE(expectedCount >>> 0, 0);
                dispRaw.writeUInt32LE(expectedSum >>> 0, 4);
                dispRaw.writeUInt32LE(expectedXor >>> 0, 8);
                const dispTag = hmacSha256(this.seeds.MACKEY, dispRaw);
                const dispTagLit = `{${Array.from(dispTag).join(',')}}`;
                const dbV = genName();
                const dGotV = genName();
                const dExpV = genName();
                const dJV = genName();
                const macBName = prims.mac_bytes;
                const hmacFn = prims.hmac256;
                dispHmacCode =
                    `local ${dbV}={bit32.extract(${chkCntV},0,8),bit32.extract(${chkCntV},8,8),bit32.extract(${chkCntV},16,8),bit32.extract(${chkCntV},24,8),` +
                    `bit32.extract(${chkSumV},0,8),bit32.extract(${chkSumV},8,8),bit32.extract(${chkSumV},16,8),bit32.extract(${chkSumV},24,8),` +
                    `bit32.extract(${chkXorV},0,8),bit32.extract(${chkXorV},8,8),bit32.extract(${chkXorV},16,8),bit32.extract(${chkXorV},24,8)} ` +
                    `local ${dGotV}=${hmacFn}(${macBName},${dbV}) local ${dExpV}=${dispTagLit} ` +
                    `for ${dJV}=1,32 do if ${dGotV}[${dJV}]~=${dExpV}[${dJV}] then ${detectVar}=true error('',0) end end `;
            }
            const dispatchVerify =
                `local ${snapV}=${this.var_V} ` +
                `do local ${chkCntV},${chkSumV},${chkXorV},${chkOkV}=${verifyFnV}() ` +
                `if ${chkCntV}~=${expectedCount} or ${chkSumV}~=${expectedSum} or ${chkXorV}~=${expectedXor} or not ${chkOkV} or ${this.var_V}~=${snapV} then ` +
                `${detectVar}=true error('',0) ` +
                `end ` +
                `${dispHmacCode}` +
                `end `;
            dispatchTable += dispatchVerify;
        }

        const useV3Binding = atVersion === 'v3' && atTarget === 'roblox' && antiTamperLevel !== 'none';
        let atDecl = '';
        let atBinding = null;
        if (useV3Binding) {
            const atOut1V = genName();
            const atOut2V = genName();
            atDecl = `local ${atOut1V},${atOut2V}=0,0 `;
            atBinding = [atOut1V, atOut2V];
        }

        const atMeta = {};
        const antiTamper = atDecl + buildAntiTamper(
            this.seeds,
            rng,
            this.var_k,
            this.encode.bind(this),
            detectVar,
            antiTamperLevel,
            atVersion,
            atTarget,
            atBinding,
            atMeta
        );

        const smVar = genName();
        const sid1 = rng.randint(1000000, 5000000);
        const sid2 = rng.randint(5000001, 9000000);
        const sid3 = rng.randint(9000001, 13000000);
        const sid4 = rng.randint(13000001, 16000000);

        const junkSids = [];
        for (let i = 0; i < 12; i++) {
            junkSids.push(rng.randint(1000000, 16000000));
        }
        const junkBlocks = [];
        for (const sid of junkSids) {
            const vA = genName();
            const vB = genName();
            const vT = genName();
            const n1 = rng.randint(100, 9999);
            const n2 = rng.randint(5, 30);
            const kind = rng.randint(1, 7);
            if (kind === 1) {
                junkBlocks.push(
                    `elseif ${smVar}==${sid} then ` +
                    `local ${vA}=${n1} ` +
                    `if (${vA}*${vA})%4==2 then ` +
                    `local ${vT}={} for ${vB}=1,${n2} do ${vT}[${vB}]=${vB}*${n1} end ` +
                    `${smVar}=${sid4} else ${smVar}=${rng.randint(1000000, 16000000)} end`
                );
            } else if (kind === 2) {
                junkBlocks.push(
                    `elseif ${smVar}==${sid} then ` +
                    `local ${vA}=${n1} ` +
                    `if (${vA}*${vA})%4==3 then ` +
                    `local ${vT}=string.rep(string.char(${rng.randint(65, 90)}),${n2}) ` +
                    `${smVar}=${sid4} else ${smVar}=${rng.randint(1000000, 16000000)} end`
                );
            } else if (kind === 3) {
                junkBlocks.push(
                    `elseif ${smVar}==${sid} then ` +
                    `local ${vA}=${n1} ` +
                    `if (${vA}%2*2+math.floor(${vA}/2)%2>3) then ` +
                    `local ${vT}={} ${vT}[${n1}]=${n2} ` +
                    `${smVar}=${sid4} else ${smVar}=${rng.randint(1000000, 16000000)} end`
                );
            } else if (kind === 4) {
                junkBlocks.push(
                    `elseif ${smVar}==${sid} then ` +
                    `local ${vA}=${n1} ` +
                    `if (${vA}*${vA})%4==2 then ` +
                    `local ${vT}='${genName()}' ` +
                    `if ${vA}==${vT} then ` +
                    `return '${genName()}' end ` +
                    `${smVar}=${sid4} else ${smVar}=${rng.randint(1000000, 16000000)} end`
                );
            } else if (kind === 5) {
                junkBlocks.push(
                    `elseif ${smVar}==${sid} then ` +
                    `local ${vA}=${n1} ` +
                    `if (${vA}*${vA})%4==3 then ` +
                    `local ${vT}='${genName()}' ` +
                    `if ${vA}==${vT} then ` +
                    `return '${genName()}' end ` +
                    `${smVar}=${sid4} else ${smVar}=${rng.randint(1000000, 16000000)} end`
                );
            } else if (kind === 6) {
                junkBlocks.push(
                    `elseif ${smVar}==${sid} then ` +
                    `local ${vA}=${n1} ` +
                    `if math.abs(${vA})<0 then ` +
                    `local ${vT}='${genName()}' ` +
                    `${smVar}=${sid4} else ${smVar}=${rng.randint(1000000, 16000000)} end`
                );
            } else {
                junkBlocks.push(
                    `elseif ${smVar}==${sid} then ` +
                    `local ${vA}=${n1} ` +
                    `if math.abs(${vA})<0 then ` +
                    `${smVar}=${sid4} else ${smVar}=${rng.randint(1000000, 16000000)} end`
                );
            }
        }
        const junkParts = junkBlocks.join(' ');

        const opqV = genName();
        const opqN = rng.randint(100, 9999);

        let rt1Decl = '';
        let rt1Expr = 'true';
        let rt2Decl = '';
        let rt2Expr = 'true';
        if (atTarget === 'roblox') {
            const encCall = (t) => this.kCall(t);
            const rt1V = genName();
            rt1Decl =
                `local ${rt1V}=(typeof~=nil) and (typeof(workspace)==${encCall('Instance')}) ` +
                `and (typeof(game)==${encCall('Instance')}) and (game.ClassName==${encCall('DataModel')}) `;
            rt1Expr = rt1V;

            const rt2V = genName();
            const rt2PartV = genName();
            const rt2BvV = genName();
            const rt2OkV = genName();
            const rt2ResV = genName();
            rt2Decl =
                `local ${rt2OkV},${rt2ResV}=pcall(function() ` +
                `local ${rt2PartV}=Instance.new(${encCall('Folder')}) ` +
                `if typeof(${rt2PartV})~=${encCall('Instance')} then return false end ` +
                `local ${rt2BvV}=Instance.new(${encCall('WeldConstraint')},${rt2PartV}) ` +
                `local ${rt2V}=typeof(${rt2BvV})==${encCall('Instance')} and ${rt2BvV}.ClassName==${encCall('WeldConstraint')} ` +
                `${rt2PartV}:Destroy() ` +
                `return ${rt2V} ` +
                `end) ` +
                `local ${rt2V}=${rt2OkV} and ${rt2ResV}==true `;
            rt2Expr = rt2V;
        }

        if (!useVm && atBinding && Object.prototype.hasOwnProperty.call(atMeta, 'out1')) {
            const [atOut1V, atOut2V] = atBinding;
            const m1 = rng.randint(0x10000000, 0xFFFFFFFF);
            const m2 = rng.randint(0x10000000, 0xFFFFFFFF);
            const x1 = ((atMeta.out1 ^ m1) >>> 0).toString(16);
            const x2 = ((atMeta.out2 ^ m2) >>> 0).toString(16);
            rt2Expr =
                `(${rt2Expr}) and (${atOut1V}==bit32.bxor(0x${x1},0x${(m1 >>> 0).toString(16)})) ` +
                `and (${atOut2V}==bit32.bxor(0x${x2},0x${(m2 >>> 0).toString(16)}))`;
        }

        const [errEnc, errCid, s0e, s2e, s3e] = this.encode('Script protection fault');
        const k = this.var_k;
        const errMsgV = genName();
        const errMsgDecl = `local ${errMsgV}=${k}("${errEnc}",1,${s0e},${errCid},${errCid},${s2e},${s3e}) `;

        let keyMixStmt = '';
        if (useVm && atBinding && !hideVmSource) {
            const [atOut1V, atOut2V] = atBinding;
            const kmIV = genName();
            const keyVName = prims.key;
            const macBName = prims.mac_bytes || '';
            const macMixPart = macBName
                ? `for ${kmIV}=1,#${macBName} do ` +
                  `${macBName}[${kmIV}]=bit32.bxor(${macBName}[${kmIV}],bit32.extract((${kmIV}%2==1) and ${atOut1V} or ${atOut2V},((${kmIV}-1)%4)*8,8)) ` +
                  `end `
                : '';
            keyMixStmt =
                `for ${kmIV}=1,8 do ` +
                `${keyVName}[${kmIV}]=bit32.bxor(${keyVName}[${kmIV}],(${kmIV}%2==1) and ${atOut1V} or ${atOut2V}) ` +
                `end ` +
                `${macMixPart}`;
        }

        const resVar = genName();
        let payloadStage;

        if (useVm) {
            const dataExpr = this.buildVmDataExpr(
                bytecode,
                prims,
                !hideVmSource ? atBinding : null,
                atMeta
            );
            const encodeFn = bcFormat === 'mltn' ? bytecodeToLua : bytecodeToLuaLegacy;
            const payload = encodeFn(
                bytecode,
                rng,
                genName,
                opmap,
                dataExpr,
                detectVar,
                prims.key || null,
                atTarget
            );
            const vmresV = genName();
            if (hideVmSource) {
                const chunkSrc = `return (function(...) ${payload} end)(...)`;
                const envNames = [
                    detectVar,
                    prims.ks,
                    prims.xorb,
                    prims.blk,
                    prims.nb,
                    prims.g3,
                    prims.key,
                    prims.mac_verify,
                ];
                const [vmLoader, vmFnV] = this.buildHiddenChunk(chunkSrc, envNames);
                payloadStage =
                    `${vmLoader}` +
                    `local ${vmresV}={true,${vmFnV}()} ` +
                    `${resVar}=${vmresV} `;
            } else {
                payloadStage =
                    `local ${vmresV}={true,(function(...) ${payload} end)()} ` +
                    `${resVar}=${vmresV} `;
            }
        } else {
            let flattened = astFlattenSource(source, rng, genName, detectVar, atTarget);
            if (flattened === null || flattened === undefined) {
                flattened = source;
            }
            const numbered = foldNumbers(flattened, rng);
            const folded = foldStrings(numbered, this.encode.bind(this), this.var_k, rng);
            const nChunks = rng.randint(MIN_CHUNKS, MAX_CHUNKS);
            const chunks = splitSource(folded, nChunks);
            payloadStage = this.buildChunkLoader(chunks, resVar);
        }

        const body =
            `local ${resVar}={true} ` +
            `${errMsgDecl}` +
            `${antiTamper}` +
            `${dispatchTable}` +
            `local ${smVar}=${sid1} ` +
            `while ${smVar} do ` +
            `if ${smVar}<${sid2} then ` +
            `if ${smVar}==${sid1} then local ${opqV}=${opqN} ${rt1Decl} ` +
            `if (${opqV}*${opqV})%4~=2 and ${rt1Expr} then ${smVar}=${sid2} else ${smVar}=${sid4} end ` +
            `${junkParts} ` +
            `end ` +
            `elseif ${smVar}==${sid2} then ` +
            `${rt2Decl} ` +
            `if not (${rt2Expr}) then ${smVar}=${sid4} else ` +
            `${keyMixStmt}` +
            `${payloadStage}` +
            `${smVar}=${sid3} ` +
            `end ` +
            `elseif ${smVar}==${sid3} then break ` +
            `elseif ${smVar}==${sid4} then ` +
            `error(${errMsgV},2) ` +
            `end end ` +
            `return ${this.var_G}(${resVar},2) `;

        const footer = buildRuntimeFooter(this.var_Q, this.var_G);

        const capTarget = atTarget.length > 0
            ? atTarget[0].toUpperCase() + atTarget.slice(1)
            : '';
        const atLabelMap = {
            full: `Full (${atVersion.toUpperCase()}-${capTarget})`,
            minimal: `Minimal (${atVersion.toUpperCase()}-${capTarget})`,
            none: 'Disabled',
        };
        const atLabel = atLabelMap[antiTamperLevel] || 'Full';
        const banner = '';

        let mode;
        if (useVm) {
            mode = hideVmSource ? 'VM (hidden source)' : 'VM (no loadstring)';
            const bcLabel = bcFormat === 'mltn'
                ? 'MLTN+MLD compressed'
                : 'plain (compression skipped, would have grown output)';
            const cffLabelMap = {
                full: 'dispatch-table',
                legacy: 'block-reorder',
                none: 'disabled',
            };
            const cffLabel = cffLabelMap[cffMode] || 'dispatch-table';
            mode = `${mode}, bytecode: ${bcLabel}, CFF: ${cffLabel}`;
        } else {
            mode = 'chunks+string-fold';
        }
        mode = `${mode}, Anti-Tamper: ${atLabel}, HMAC: ${noHmac ? 'disabled' : 'enabled'}`;
        return [banner + header + body + footer, mode];
    }
}
