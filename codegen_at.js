import { Buf as Buffer, sha256, sha1, md5, randomBytes } from './compat.js';
import { genName } from './codegen_base.js';

const BLAKE2B_IV = [
  0x6a09e667f3bcc908n, 0xbb67ae8584caa73bn, 0x3c6ef372fe94f82bn, 0xa54ff53a5f1d36f1n,
  0x510e527fade682d1n, 0x9b05688c2b3e6c1fn, 0x1f83d9abfb41bd6bn, 0x5be0cd19137e2179n,
];

const BLAKE2B_SIGMA = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],
  [11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4],
  [7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8],
  [9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13],
  [2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9],
  [12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11],
  [13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10],
  [6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5],
  [10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0],
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],
];

const MASK64 = 0xFFFFFFFFFFFFFFFFn;

function rotr64(x, n) {
  return ((x >> n) | (x << (64n - n))) & MASK64;
}

function blake2bG(v, a, b, c, d, x, y) {
  v[a] = (v[a] + v[b] + x) & MASK64;
  v[d] = rotr64(v[d] ^ v[a], 32n);
  v[c] = (v[c] + v[d]) & MASK64;
  v[b] = rotr64(v[b] ^ v[c], 24n);
  v[a] = (v[a] + v[b] + y) & MASK64;
  v[d] = rotr64(v[d] ^ v[a], 16n);
  v[c] = (v[c] + v[d]) & MASK64;
  v[b] = rotr64(v[b] ^ v[c], 63n);
}

function blake2b256(input) {
  const h = BLAKE2B_IV.slice();
  h[0] ^= 0x01010020n;
  const paddedLen = input.length === 0 ? 128 : Math.ceil(input.length / 128) * 128;
  const buf = Buffer.alloc(paddedLen);
  input.copy(buf);
  const blocks = paddedLen / 128;
  for (let blk = 0; blk < blocks; blk++) {
    const isLast = blk === blocks - 1;
    const t = BigInt(isLast ? input.length : (blk + 1) * 128);
    const offset = blk * 128;
    const m = new Array(16);
    for (let i = 0; i < 16; i++) {
      m[i] = buf.readBigUInt64LE(offset + i * 8);
    }
    const v = new Array(16);
    for (let i = 0; i < 8; i++) {
      v[i] = h[i];
      v[i + 8] = BLAKE2B_IV[i];
    }
    v[12] ^= t & MASK64;
    v[13] ^= t >> 64n;
    if (isLast) v[14] ^= MASK64;
    for (let r = 0; r < 12; r++) {
      const s = BLAKE2B_SIGMA[r];
      blake2bG(v, 0, 4, 8, 12, m[s[0]], m[s[1]]);
      blake2bG(v, 1, 5, 9, 13, m[s[2]], m[s[3]]);
      blake2bG(v, 2, 6, 10, 14, m[s[4]], m[s[5]]);
      blake2bG(v, 3, 7, 11, 15, m[s[6]], m[s[7]]);
      blake2bG(v, 0, 5, 10, 15, m[s[8]], m[s[9]]);
      blake2bG(v, 1, 6, 11, 12, m[s[10]], m[s[11]]);
      blake2bG(v, 2, 7, 8, 13, m[s[12]], m[s[13]]);
      blake2bG(v, 3, 4, 9, 14, m[s[14]], m[s[15]]);
    }
    for (let i = 0; i < 8; i++) {
      h[i] = (h[i] ^ v[i] ^ v[i + 8]) & MASK64;
    }
  }
  const out = Buffer.allocUnsafe(32);
  for (let i = 0; i < 4; i++) {
    out.writeBigUInt64LE(h[i], i * 8);
  }
  return out;
}

export function buildAntiTamperV1(seeds, rng, varK, encodeFn, detectVar = null, level = 'full') {
  if (level !== 'full' && level !== 'minimal' && level !== 'none') level = 'full';
  if (level === 'none') return '';

  const killV = genName(), dbV = genName(), t0V = genName(), t1V = genName();
  const tiV = genName(), accV = genName(), loop2V = genName(), evV = genName();
  const mtV = genName(), tbV = genName(), trapV = genName(), nstrV = genName();
  const fnparamXV = genName(), okV = genName(), erV = genName(), fnV = genName();
  const chV = genName(), hkV = genName(), leV = genName(), lok1V = genName();
  const lenv1V = genName(), lok2V = genName(), lenv2V = genName(), lfnV = genName();
  const lnV = genName(), lkV = genName(), lreqV = genName(), lresV = genName();
  const susV = genName(), dcV = genName(), otypeV = genName(), opcallV = genName();
  const oerrorV = genName(), ostrV = genName(), odbgV = genName(), dfnV = genName(), dmpV = genName();

  const m1 = rng.randint(0x2000, 0xEFFF);
  const m2 = rng.randint(0x2000, 0xEFFF);
  const m3 = rng.randint(0x2000, 0xEFFF);
  const timingLimit = 3.0;
  const loopCount = 100000;

  const executorGlobals = [];
  const debuggerNames = [
    'MobDebug', 'remdebug', 'RemDebug', 'LuaSocket',
    'ldb', '__debugger', 'BreakpointHook',
  ];

  const luneModules = [
    '@lune/datetime', '@lune/fs', '@lune/luau', '@lune/net',
    '@lune/process', '@lune/regex', '@lune/roblox', '@lune/serde',
    '@lune/stdio', '@lune/task',
    'datetime', 'fs', 'luau', 'net',
    'process', 'regex', 'roblox', 'serde', 'stdio', 'task',
    '@lune/date', '@lune/fs/promises', '@lune/stream', '@lune/url',
    '@lune/path', '@lune/child_process', '@lune/encoding',
    '@lune/compression', '@lune/base64', '@lune/random', '@lune/utf8',
    '@lune/hex', '@lune/format', '@lune/fetch', '@lune/timer',
    '@lune/cli', '@lune/ini', '@lune/toml', '@lune/yaml',
    '@lune/discord', '@lune/scheduler', '@lune/cors', '@lune/profiler',
    '@lune/repl', '@lune/terminal', '@lune/assert', '@lune/bench',
    '@lune/buffer', '@lune/cache', '@lune/clipboard', '@lune/color',
    '@lune/config', '@lune/datastore', '@lune/diff', '@lune/dns',
    '@lune/env', '@lune/event', '@lune/expect', '@lune/glob',
    '@lune/html', '@lune/http', '@lune/jwt', '@lune/log',
    '@lune/markdown', '@lune/mime', '@lune/mysql', '@lune/robot',
    '@lune/semver', '@lune/shell', '@lune/signal', '@lune/socket',
    '@lune/sqlite', '@lune/test', '@lune/uuid', '@lune/worker',
    '@lune/crypto',
  ];

  const luteModules = [
    '@lute/fs', '@lute/net', '@lute/task', '@lute/process',
    '@lute/crypto', '@lute/luau', '@lute/vm', '@lute/time',
    '@std/fs', '@std/net', '@std/task', '@std/process',
    '@std/crypto', '@std/luau', '@std/io', '@std/testing',
    '@std/assert', '@std/lint',
    '@lute/date', '@lute/stream', '@lute/url', '@lute/path',
    '@lute/encoding', '@lute/compression', '@lute/serde',
    '@lute/base64', '@lute/random', '@lute/utf8', '@lute/hex',
    '@lute/format', '@lute/timer', '@lute/cli', '@lute/ini',
    '@lute/toml', '@lute/yaml', '@lute/discord', '@lute/scheduler',
    '@lute/cors', '@lute/profiler', '@lute/repl', '@lute/terminal',
    '@lute/roblox', '@lute/assert', '@lute/bench', '@lute/buffer',
    '@lute/cache', '@lute/clipboard', '@lute/color', '@lute/config',
    '@lute/datastore', '@lute/diff', '@lute/dns', '@lute/env',
    '@lute/event', '@lute/expect', '@lute/glob', '@lute/html',
    '@lute/http', '@lute/jwt', '@lute/log', '@lute/markdown',
    '@lute/mime', '@lute/mysql', '@lute/regex', '@lute/robot',
    '@lute/semver', '@lute/shell', '@lute/signal', '@lute/socket',
    '@lute/sqlite', '@lute/test', '@lute/uuid', '@lute/worker',
    '@testez', '@jsdotlua/jest',
  ];

  const jsEnvGlobals = [
    'wally', 'rojo', 'selene', 'darklua', 'luau_lsp', 'remodel',
    'tarmac', 'stylua', 'lemur', 'busted', 'luaunit', 'telescope',
    'plugin', 'fetch', 'console', 'setTimeout', 'setInterval',
    'Buffer', 'AbortController', 'AbortSignal', 'clearInterval',
    'clearTimeout', 'crypto', 'performance', 'global', 'Headers',
    'Request', 'Response', 'TextDecoder', 'TextEncoder',
    'atob', 'btoa', 'self', 'FormData', 'Blob', 'File',
    'URLSearchParams', 'Event', 'CustomEvent', 'structuredClone',
    '__dirname', '__filename', 'alert', 'confirm', 'prompt',
    'navigator', 'location', 'history', 'window', 'document',
    'XMLHttpRequest', 'EventTarget', 'MessageChannel',
    'BroadcastChannel', 'queueMicrotask', 'reportError',
    'DOMException', 'requestAnimationFrame', 'cancelAnimationFrame',
    'matchMedia', 'postMessage', 'Worker', 'SharedWorker',
    'ServiceWorker', 'IndexedDB', 'localStorage', 'sessionStorage',
    'caches', 'Cache', 'CacheStorage', 'globalThis', 'URL',
    'FileReader', 'FileList', 'FileSystem', 'DirectoryEntry',
    'DOMError', 'DOMImplementation', 'DOMTokenList',
    'DocumentFragment', 'Element', 'HTMLElement', 'HTMLDocument',
    'Node', 'NodeList', 'MouseEvent', 'KeyboardEvent', 'FocusEvent',
    'UIEvent', 'WheelEvent', 'CompositionEvent', 'DragEvent',
    'ClipboardEvent', 'PointerEvent', 'TouchEvent', 'GamepadEvent',
    'MediaQueryList', 'MediaQueryListEvent',
    'Screen', 'History', 'Location', 'Navigator', 'BarProp',
    'External', 'ApplicationCache', 'Storage', 'StorageEvent',
    'CloseEvent', 'MessageEvent', 'ErrorEvent', 'PopStateEvent',
    'HashChangeEvent', 'PageTransitionEvent', 'PromiseRejectionEvent',
    'BeforeUnloadEvent', 'SecurityPolicyViolationEvent',
    'XMLHttpRequestEventTarget', 'XMLHttpRequestUpload', 'FetchEvent',
    'ServiceWorkerRegistration', 'ServiceWorkerGlobalScope',
    'WorkerGlobalScope', 'DedicatedWorkerGlobalScope',
    'SharedWorkerGlobalScope', 'Worklet', 'AudioWorklet',
    'PaintWorklet', 'LayoutWorklet', 'AnimationWorklet',
    'CSS', 'CSSStyleDeclaration', 'CSSStyleSheet', 'StyleSheet',
    'StyleSheetList', 'StyleMedia', 'MediaList', 'MediaError',
    'MediaSource', 'SourceBuffer', 'SourceBufferList', 'TextTrack',
    'TextTrackList', 'TextTrackCue', 'VTTCue', 'VTTRegion',
    'CanvasRenderingContext2D', 'CanvasGradient', 'CanvasPattern',
    'ImageBitmap', 'ImageBitmapRenderingContext', 'OffscreenCanvas',
    'HTMLCanvasElement', 'HTMLImageElement', 'HTMLVideoElement',
    'HTMLAudioElement', 'HTMLMediaElement', 'HTMLSourceElement',
    'HTMLTrackElement', 'HTMLFormElement', 'HTMLInputElement',
    'HTMLButtonElement', 'HTMLSelectElement', 'HTMLOptionElement',
    'HTMLTextAreaElement', 'HTMLLabelElement', 'HTMLFieldSetElement',
    'HTMLLegendElement', 'HTMLDataListElement', 'HTMLOutputElement',
    'HTMLProgressElement', 'HTMLMeterElement', 'HTMLDetailsElement',
    'HTMLDialogElement', 'HTMLMenuElement', 'HTMLMenuItemElement',
    'HTMLSummaryElement', 'HTMLDivElement', 'HTMLSpanElement',
    'HTMLHeadingElement', 'HTMLParagraphElement', 'HTMLPreElement',
    'HTMLQuoteElement', 'HTMLOListElement', 'HTMLUListElement',
    'HTMLLIElement', 'HTMLDListElement', 'HTMLDTElement',
    'HTMLDDElement', 'HTMLTableElement', 'HTMLTableCaptionElement',
    'HTMLTableColElement', 'HTMLTableSectionElement',
    'HTMLTableRowElement', 'HTMLTableCellElement',
    'HTMLTableDataCellElement', 'HTMLTableHeaderCellElement',
    'HTMLFrameSetElement', 'HTMLFrameElement', 'HTMLIFrameElement',
    'HTMLEmbedElement', 'HTMLObjectElement', 'HTMLParamElement',
    'HTMLMapElement', 'HTMLAreaElement', 'HTMLScriptElement',
    'HTMLNoScriptElement', 'HTMLStyleElement', 'HTMLLinkElement',
    'HTMLBaseElement', 'HTMLHeadElement', 'HTMLTitleElement',
    'HTMLMetaElement', 'HTMLBodyElement', 'HTMLHtmlElement',
    'HTMLUnknownElement',
    'SVGElement', 'SVGGraphicsElement', 'SVGSVGElement',
    'SVGRectElement', 'SVGCircleElement', 'SVGEllipseElement',
    'SVGLineElement', 'SVGPolylineElement', 'SVGPolygonElement',
    'SVGPathElement', 'SVGTextElement', 'SVGTSpanElement',
    'SVGTextPathElement', 'SVGImageElement', 'SVGForeignObjectElement',
    'SVGDefsElement', 'SVGGElement', 'SVGSymbolElement',
    'SVGUseElement', 'SVGMarkerElement', 'SVGClipPathElement',
    'SVGMaskElement', 'SVGLinearGradientElement',
    'SVGRadialGradientElement', 'SVGStopElement', 'SVGPatternElement',
    'SVGScriptElement', 'SVGStyleElement', 'SVGAnimateElement',
    'SVGAnimateMotionElement', 'SVGAnimateTransformElement',
    'SVGSetElement', 'SVGMetadataElement', 'SVGViewElement',
    'SVGSwitchElement', 'SVGDescElement', 'SVGTitleElement',
  ];

  function encCall(name) {
    const [enc, cid, s0, s2, s3] = encodeFn(name);
    return `${varK}("${enc}",1,${s0},${cid},${cid},${s2},${s3})`;
  }

  const dc = debuggerNames.map((dn) => `if rawget(${evV},${encCall(dn)})~=nil then ${detectVar}=true ${killV}() end`).join(' ');
  const execChecks = executorGlobals.map((eg) => `if rawget(${evV},${encCall(eg)})~=nil then ${detectVar}=true ${killV}() end`).join(' ');
  const luneCheckG = luneModules.map((m) => `if ${leV}[${encCall(m)}]~=nil then ${susV}=${susV}+1 end`).join(' ');
  const luteCheckG = luteModules.map((m) => `if ${leV}[${encCall(m)}]~=nil then ${susV}=${susV}+1 end`).join(' ');
  const luneCheckReq = luneModules.map((m) => `do local ${lok1V},${lresV}=pcall(${lreqV},${encCall(m)}) if ${lok1V} and ${lresV}~=nil then ${susV}=${susV}+1 end end`).join(' ');
  const luteCheckReq = luteModules.map((m) => `do local ${lok1V},${lresV}=pcall(${lreqV},${encCall(m)}) if ${lok1V} and ${lresV}~=nil then ${susV}=${susV}+1 end end`).join(' ');
  const jsEnvCheckG = jsEnvGlobals.map((m) => `if ${leV}[${encCall(m)}]~=nil then ${susV}=${susV}+1 end`).join(' ');

  const melodieMessages = [
    "Melodie doesn't approve of skidding be a good boy",
    'Melodie caught you tampering with the bytecode :3',
    'Meloten and Melodie protect this territory',
    'Melodie says: reverse engineering strictly prohibited',
    'Melodie detected an unauthorized debugger or hook',
  ];
  const decoyMessage = rng.choice(melodieMessages);
  const decoyEnc = encCall(decoyMessage);

  function buildKillV(spamV, spamIV, spamNV, decoyExpr) {
    const variant = rng.randint(1, 4);
    const waitExpr = rng.choice([
      'if task then task.wait(0) elseif coroutine then coroutine.yield() end',
      'if coroutine then coroutine.yield() elseif task then task.wait(0) end',
      'if wait then wait(0) elseif task then task.wait(0) end',
    ]);
    const junk1 = rng.randint(1000, 9999);
    const setDetect = detectVar ? `${detectVar}=true ` : '';
    const spamStmt = (
      `${setDetect}` +
      `if not ${spamV} then ${spamV}=true ` +
      `local ${spamNV}=math.random(5,10) ` +
      `for ${spamIV}=1,${spamNV} do print(${decoyExpr}) end end `
    );
    const loopV = genName(), cnt2V = genName(), f1V = genName(), f2V = genName();
    const melodieTick = `print(${decoyExpr}) `;
    if (variant === 1) {
      return `function() ${spamStmt} error('',0) local ${loopV}=true while ${loopV} do ${melodieTick}${waitExpr} error('',0) end end`;
    }
    if (variant === 2) {
      return `function() ${spamStmt} local ${cnt2V}=${junk1} while true do ${cnt2V}=${cnt2V}+1 ${melodieTick}${waitExpr} if ${cnt2V}>${junk1} then error('',0) end end end`;
    }
    if (variant === 3) {
      return `function() ${spamStmt} local ${cnt2V}=0 repeat ${cnt2V}=${cnt2V}+1 ${melodieTick}${waitExpr} error('',0) until ${cnt2V}<0 end`;
    }
    return `function() ${spamStmt} local ${f1V} local ${f2V}=function() ${melodieTick}${waitExpr} error('',0) return ${f1V}() end ${f1V}=${f2V} return ${f2V}() end`;
  }

  const spamV = genName(), spamIV = genName(), spamNV = genName();
  const killBody = buildKillV(spamV, spamIV, spamNV, decoyEnc);

  const errProbeMarker = `__mv_${rng.randint(100000, 999999)}_${randomBytes(6).toString('hex')}`;
  const probeV = genName(), ic1V = genName(), loopvarV = genName();

  const errProbeCheck = (
    `do local ${probeV}=function(${fnV}) ` +
    `local ${okV},${erV}=${opcallV}(${fnV}) ` +
    `if ${otypeV}(${erV})~='string' then return false end ` +
    `return string.find(${erV},'${errProbeMarker}')~=nil end ` +
    `local ${ic1V}=true ` +
    `for ${loopvarV}=1,5 do ` +
    `if not ${probeV}(function() ${oerrorV}('${errProbeMarker}') end) then ${ic1V}=false end ` +
    `end ` +
    `if not ${ic1V} then ${detectVar}=true ${killV}() end ` +
    `end `
  );

  const idcF1V = genName(), idcF2V = genName();
  const idcS1aV = genName(), idcS1bV = genName(), idcS2aV = genName(), idcS2bV = genName();
  const idcOk1V = genName(), idcOk2V = genName(), idcL1V = genName(), idcL2V = genName();

  const identityConsistencyCheck = (
    `do local ${idcF1V}=function() end local ${idcF2V}=function() end ` +
    `local ${idcS1aV}=${ostrV}(${idcF1V}) local ${idcS2aV}=${ostrV}(${idcF2V}) ` +
    `local ${idcS1bV}=${ostrV}(${idcF1V}) local ${idcS2bV}=${ostrV}(${idcF2V}) ` +
    `if ${idcS1aV}~=${idcS1bV} then ${detectVar}=true ${killV}() end ` +
    `if ${idcS2aV}~=${idcS2bV} then ${detectVar}=true ${killV}() end ` +
    `if ${idcS1aV}==${idcS2aV} then ${detectVar}=true ${killV}() end ` +
    `if ${odbgV} and ${odbgV}.info then ` +
    `local ${idcOk1V},${idcL1V}=${opcallV}(${odbgV}.info,${idcF1V},'l') ` +
    `local ${idcOk2V},${idcL2V}=${opcallV}(${odbgV}.info,${idcF1V},'l') ` +
    `if ${idcOk1V} and ${idcOk2V} and ${otypeV}(${idcL1V})=='number' and ${otypeV}(${idcL2V})=='number' and ${idcL1V}~=${idcL2V} then ${detectVar}=true ${killV}() end ` +
    `end end `
  );

  const statNV = genName(), statAcc1V = genName(), statAcc2V = genName(), statLenV = genName();
  const statPosV = genName(), statValV = genName(), statShouldV = genName(), statArrV = genName();
  const statIV = genName(), statTmpV = genName(), statJV = genName();

  const statisticalCheck = (
    `do local ${statNV}=math.random(8,24) ` +
    `local ${statAcc1V}=0 local ${statAcc2V}=0 ` +
    `for ${statIV}=1,${statNV} do ` +
    `local ${statLenV}=math.random(1,64) ` +
    `local ${statValV}=math.random(0,255) ` +
    `local ${statPosV}=math.random(1,${statLenV}) ` +
    `local ${statShouldV}=math.random(1,2)==1 ` +
    `local ${statArrV}={${opcallV}(function() ` +
    `if ${statShouldV} then ${oerrorV}('${errProbeMarker}_S',0) end ` +
    `local ${statTmpV}={} for ${statJV}=1,${statLenV} do ${statTmpV}[${statJV}]=math.random(0,255) end ` +
    `${statTmpV}[${statPosV}]=${statValV} return ${statTmpV}[${statPosV}] end)} ` +
    `if ${statShouldV} then ` +
    `if ${statArrV}[1]~=false then ${detectVar}=true ${killV}() end ` +
    `else ` +
    `if ${statArrV}[1]~=true then ${detectVar}=true ${killV}() end ` +
    `${statAcc1V}=(${statAcc1V}+${statArrV}[2])%256 ` +
    `${statAcc2V}=(${statAcc2V}+${statValV})%256 ` +
    `end ` +
    `end ` +
    `if ${statAcc1V}~=${statAcc2V} then ${detectVar}=true ${killV}() end ` +
    `end `
  );

  const physPartV = genName(), physOkV = genName(), physBvV = genName(), physVelV = genName();
  const physBpV = genName(), physYV = genName(), physFallV = genName(), physVyV = genName();
  const physGV = genName(), physPlayerV = genName(), physThreadV = genName(), physAV = genName();
  const physBV = genName(), physOkmtV = genName(), physV1V = genName(), physV2V = genName();
  const physMtV = genName(), physTV = genName(), physVelyV = genName(), physBp2V = genName();
  const physMtvalV = genName(), physPart2V = genName(), physOkpartV = genName();
  const physOksettingsV = genName(), physSettingsV = genName();

  const robloxBehaviorCheck = (
    `do local ${physOkV}=${opcallV}(function() ` +
    `local ${physPartV}=Instance.new('Part') ` +
    `${physPartV}.Shape=Enum.PartType.Cylinder ` +
    `${physPartV}.Parent=workspace ` +
    `if ${physPartV}.Parent~=workspace then ${detectVar}=true ${killV}() end ` +
    `if ${physPartV}.Shape~=Enum.PartType.Cylinder then ${detectVar}=true ${killV}() end ` +
    `${physPartV}:Destroy() ` +
    `if not ${opcallV}(function() return workspace.CurrentCamera.CFrame:Inverse() end) then ${detectVar}=true ${killV}() end ` +
    `if not ${opcallV}(function() local ${physV1V}=Vector3.new(1,2,3) local ${physV2V}=Vector3.new(1.0001,2.0001,3.0001) return ${physV1V}:FuzzyEq(${physV2V}) end) then ${detectVar}=true ${killV}() end ` +
    `local ${physPlayerV}=game.Players.LocalPlayer ` +
    `if ${otypeV}(${physPlayerV})~='userdata' or typeof(${physPlayerV})~='Instance' or not ${physPlayerV}.Name or not ${physPlayerV}.Parent or not ${physPlayerV}.Parent.Name then ${detectVar}=true ${killV}() end ` +
    `local ${physThreadV}=task.spawn(function() end) ` +
    `task.cancel(${physThreadV}) ` +
    `if ${otypeV}(${physThreadV})~='thread' then ${detectVar}=true ${killV}() end ` +
    `local ${physAV},${physBV}=${opcallV}(function() loadstring('abc')() end) ` +
    `if ${physAV} then ${detectVar}=true ${killV}() end ` +
    `if not ${physBV} then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(typeof)~='function' then ${detectVar}=true ${killV}() end ` +
    `if typeof({})~='table' then ${detectVar}=true ${killV}() end ` +
    `if typeof(game)~='Instance' then ${detectVar}=true ${killV}() end ` +
    `if not ${opcallV}(function() return ${odbgV}.getinfo(print).what=='C' end) then ${detectVar}=true ${killV}() end ` +
    `local ${physOkmtV},${physMtvalV}=${opcallV}(function() local ${physTV}={} local ${physMtV}={__index={a=1}} setmetatable(${physTV},${physMtV}) return ${physTV}.a end) ` +
    `if not ${physOkmtV} or ${physMtvalV}~=1 then ${detectVar}=true ${killV}() end ` +
    `local ${physOkpartV},${physPart2V}=${opcallV}(function() return Instance.new('Part') end) ` +
    `if not ${physOkpartV} or typeof(${physPart2V})~='Instance' then ${detectVar}=true ${killV}() end ` +
    `local ${physOksettingsV},${physSettingsV}=${opcallV}(function() return settings() end) ` +
    `if not ${physOksettingsV} or ${otypeV}(${physSettingsV})~='userdata' then ${detectVar}=true ${killV}() end ` +
    `local ${physBvV}=Instance.new('Part') ` +
    `${physBvV}.Anchored=false ` +
    `${physBvV}.Parent=workspace ` +
    `local ${physVelV}=Instance.new('BodyVelocity',${physBvV}) ` +
    `${physVelV}.Velocity=Vector3.new(0,10,0) ` +
    `task.wait(0.2) ` +
    `local ${physVelyV}=${physBvV}.AssemblyLinearVelocity ` +
    `${physBvV}:Destroy() ` +
    `if not (${physVelyV} and ${physVelyV}.Y>1) then ${detectVar}=true ${killV}() end ` +
    `local ${physBpV}=Instance.new('Part') ` +
    `${physBpV}.Position=Vector3.new(0,10,0) ` +
    `${physBpV}.Anchored=false ` +
    `${physBpV}.Parent=workspace ` +
    `local ${physBp2V}=Instance.new('BodyPosition',${physBpV}) ` +
    `${physBp2V}.Position=Vector3.new(0,50,0) ` +
    `${physBp2V}.D=1000 ${physBp2V}.P=10000 ` +
    `${physBp2V}.MaxForce=Vector3.new(0,4000,0) ` +
    `task.wait(0.3) ` +
    `local ${physYV}=${physBpV}.Position.Y ` +
    `${physBpV}:Destroy() ` +
    `if not (${physYV}>20) then ${detectVar}=true ${killV}() end ` +
    `local ${physFallV}=Instance.new('Part') ` +
    `${physFallV}.Anchored=false ` +
    `${physFallV}.Position=Vector3.new(0,20,0) ` +
    `${physFallV}.Parent=workspace ` +
    `task.wait(0.3) ` +
    `local ${physVyV}=${physFallV}.AssemblyLinearVelocity.Y ` +
    `${physFallV}:Destroy() ` +
    `local ${physGV}=-workspace.Gravity*0.3 ` +
    `if not (${physVyV} and math.abs(${physVyV}-${physGV})<5) then ${detectVar}=true ${killV}() end ` +
    `end) ` +
    `if not ${physOkV} then ${detectVar}=true ${killV}() end ` +
    `end `
  );

  const objTrapV = genName(), objTrapMtV = genName(), objTrapHitV = genName();
  const objTrapFnV = genName(), objTrapPxV = genName();
  const tostringTrapCheck = (
    `do local ${objTrapHitV}=false ` +
    `local ${objTrapMtV}={__tostring=function() ${objTrapHitV}=true return '' end} ` +
    `local ${objTrapV}=setmetatable({},${objTrapMtV}) ` +
    `local ${objTrapFnV}=function(${objTrapPxV}) return ${ostrV}(${objTrapPxV}) end ` +
    `${objTrapFnV}(${objTrapV}) ` +
    `if not ${objTrapHitV} then ${detectVar}=true ${killV}() end ` +
    `end `
  );

  const riskyChecks = level === 'full'
    ? `${errProbeCheck}${identityConsistencyCheck}${statisticalCheck}${robloxBehaviorCheck}`
    : '';

  return (
    `local ${susV}=0 ` +
    `local ${spamV}=false ` +
    `local ${killV} ${killV}=${killBody} ` +
    `local ${otypeV}=type ` +
    `local ${opcallV}=pcall ` +
    `local ${oerrorV}=error ` +
    `local ${ostrV}=tostring ` +
    `local ${odbgV}=debug ` +
    `local ${dbV}=debug ` +
    `if ${otypeV}(rawget)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(rawset)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(setmetatable)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(getmetatable)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(pcall)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(xpcall)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(error)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(type)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(tostring)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(tonumber)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(select)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(ipairs)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(pairs)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(next)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(unpack or table.unpack)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(string.byte)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(string.char)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(string.len)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(string.sub)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(string.rep)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(string.find)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(string.format)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(table.concat)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(table.insert)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(table.remove)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(math.floor)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(math.abs)~='function' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(math.huge)~='number' then ${detectVar}=true ${killV}() end ` +
    `if ${otypeV}(_VERSION)~='string' then ${detectVar}=true ${killV}() end ` +
    `if not(1/0==math.huge) then ${detectVar}=true ${killV}() end ` +
    `if not(math.huge==math.huge*2) then ${detectVar}=true ${killV}() end ` +
    `if not(0/0~=0/0) then ${detectVar}=true ${killV}() end ` +
    `if not(-1/0==-math.huge) then ${detectVar}=true ${killV}() end ` +
    `if math.abs(-${m1})~=${m1} then ${detectVar}=true ${killV}() end ` +
    `if math.floor(${m1}+0.9)~=${m1} then ${detectVar}=true ${killV}() end ` +
    `do local ${okV},${erV}=${opcallV}(function() error(${m1}) end) if ${okV} then ${detectVar}=true ${killV}() end if ${otypeV}(${erV})~='string' then ${detectVar}=true ${killV}() end end ` +
    `do local ${tiV}=os and ${otypeV}(os.clock)=='function' and os.clock or (${otypeV}(tick)=='function' and tick) or nil local ${t0V}=${tiV} and ${tiV}() or 0 local ${accV}=0 for ${loop2V}=1,${loopCount} do ${accV}=${accV}+1 end local ${t1V}=${tiV} and ${tiV}() or 0 if ${accV}~=${loopCount} then ${detectVar}=true ${killV}() end if ${tiV} and (${t1V}-${t0V})>${timingLimit} then ${detectVar}=true ${killV}() end end ` +
    `do local ${tbV}={} local ${trapV}=false local ${mtV}={__newindex=function() ${trapV}=true end,__index=function() ${trapV}=true end} setmetatable(${tbV},${mtV}) local ${okV}=${opcallV}(function() ${tbV}[${m2}]=${m3} end) setmetatable(${tbV},nil) if not ${trapV} then ${detectVar}=true ${killV}() end end ` +
    `do local ${fnV}=function(${fnparamXV}) return ${fnparamXV}*${m2}+${m3} end if ${otypeV}(${fnV})~='function' then ${detectVar}=true ${killV}() end if ${fnV}(0)~=${m3} then ${detectVar}=true ${killV}() end if ${fnV}(1)~=${m2}+${m3} then ${detectVar}=true ${killV}() end local ${okV},${erV}=${opcallV}(${fnV},'z') if ${okV} then ${detectVar}=true ${killV}() end end ` +
    `do local ${nstrV}=${ostrV}(${m1}+${m2}) if ${otypeV}(${nstrV})~='string' then ${detectVar}=true ${killV}() end if tonumber(${nstrV})~=(${m1}+${m2}) then ${detectVar}=true ${killV}() end end ` +
    `do if ${otypeV}(${m1})~='number' then ${detectVar}=true ${killV}() end if ${otypeV}('')~='string' then ${detectVar}=true ${killV}() end if ${otypeV}({})~='table' then ${detectVar}=true ${killV}() end if ${otypeV}(nil)~='nil' then ${detectVar}=true ${killV}() end if ${otypeV}(true)~='boolean' then ${detectVar}=true ${killV}() end if ${otypeV}(${otypeV})~='function' then ${detectVar}=true ${killV}() end end ` +
    `do local ${chV}=${ostrV}(${m1}):rep(3) if #${chV}~=3*#${ostrV}(${m1}) then ${detectVar}=true ${killV}() end end ` +
    `local ${evV}=(getfenv and getfenv(0)) or _ENV or {} ` +
    `if ${otypeV}(${evV})~='table' then ${detectVar}=true ${killV}() end ` +
    `${dc} ` +
    `${execChecks} ` +
    `if rawget(${evV},'__BREAKPOINT__')~=nil then ${detectVar}=true ${killV}() end ` +
    `if rawget(${evV},'__DEBUG__')~=nil then ${detectVar}=true ${killV}() end ` +
    `if rawget(${evV},'__ATTACHED__')~=nil then ${detectVar}=true ${killV}() end ` +
    `do local ${lreqV}=require ` +
    `local ${lenv1V}=_G ` +
    `if type(${lenv1V})=='table' then ${leV}=${lenv1V} ${luneCheckG} ${luteCheckG} ${jsEnvCheckG} end ` +
    `local ${lok2V},${lenv2V}=pcall(function() return _ENV end) ` +
    `if ${lok2V} and ${lenv2V} and type(${lenv2V})=='table' and ${lenv2V}~=_G then ${leV}=${lenv2V} ${luneCheckG} ${luteCheckG} ${jsEnvCheckG} end ` +
    `do local ${lok1V},${lfnV}=pcall(function() ` +
    `local ${lnV}=load or loadstring ` +
    `if type(${lnV})~='function' then return nil end ` +
    `local ${lkV}=${lnV}('return _ENV') ` +
    `if type(${lkV})~='function' then return nil end ` +
    `return ${lkV}() end) ` +
    `if ${lok1V} and ${lfnV} and type(${lfnV})=='table' and ${lfnV}~=_G then ${leV}=${lfnV} ${luneCheckG} ${luteCheckG} ${jsEnvCheckG} end end ` +
    `if type(${lreqV})=='function' then ${luneCheckReq} ${luteCheckReq} end ` +
    `end ` +
    `do local ${dmpV}=${otypeV}(string)=='table' and string.dump ` +
    `local ${dfnV}={${otypeV},${opcallV},${oerrorV},${ostrV},tonumber,rawget,rawset,setmetatable,getmetatable,select,ipairs,pairs,next,string.byte,string.char,string.sub,string.find,string.format,table.concat,table.insert,table.remove,math.floor,math.abs} ` +
    `if ${dmpV} then for _,${fnV} in ipairs(${dfnV}) do ` +
    `local ${okV}=${opcallV}(${dmpV},${fnV}) ` +
    `if ${okV} then ${detectVar}=true ${killV}() end ` +
    `end end ` +
    `end ` +
    `do local ${dcV}=${susV}>0 ` +
    `local ${okV}=pcall(function() end) ` +
    `if ${dcV} then print(${decoyEnc}) ${detectVar}=true ${killV}() end ` +
    `end ` +
    `${tostringTrapCheck}` +
    `${riskyChecks}`
  );
}

export function buildAntiTamperV2(seeds, rng, varK, encodeFn, detectVar = null, target = 'luau', level = 'full') {
  if (level !== 'full' && level !== 'minimal' && level !== 'none') level = 'full';
  if (level === 'none') return '';

  function encCall(text) {
    const [enc, cid, s0, s2, s3] = encodeFn(text);
    return `${varK}("${enc}",1,${s0},${cid},${cid},${s2},${s3})`;
  }

  const melodieMessages = [
    "Melodie doesn't approve of skidding be a good boy",
    'Melodie caught you tampering with the bytecode :3',
    'Meloten and Melodie protect this territory',
    'Melodie says: reverse engineering strictly prohibited',
    'Melodie detected an unauthorized debugger or hook',
  ];
  const decoyMessage = rng.choice(melodieMessages);
  const decoyEnc = encCall(decoyMessage);

  const susV = genName(), spamV = genName(), spamIV = genName(), spamNV = genName();
  const killV = genName(), loopV = genName();
  const setDetect = detectVar ? `${detectVar}=true ` : '';
  const waitExpr = rng.choice([
    'if task and task.wait then task.wait(0) elseif coroutine and coroutine.yield then coroutine.yield() end',
    'if coroutine and coroutine.yield then coroutine.yield() elseif task and task.wait then task.wait(0) end',
  ]);
  const spamStmt = (
    `${setDetect}` +
    `if not ${spamV} then ${spamV}=true ` +
    `local ${spamNV}=math.random(5,10) ` +
    `for ${spamIV}=1,${spamNV} do print(${decoyEnc}) end end `
  );
  const killBody = (
    `function() ${spamStmt}error('',0) ` +
    `local ${loopV}=true while ${loopV} do print(${decoyEnc}) ${waitExpr} error('',0) end end`
  );

  const canaryToken = `WO_${rng.randint(1000000, 9999999)}`;
  const tokCall = encCall(canaryToken);

  const tfV = genName(), retV = genName(), ok1V = genName(), ok2V = genName(), ok3V = genName();
  const srcV = genName(), clV = genName(), arrV = genName(), lockV = genName(), okV = genName();
  const mtTV = genName(), trapHitV = genName(), mtOV = genName(), pOkV = genName(), pMsgV = genName();
  const f1V = genName(), f2V = genName(), cfV = genName(), sV = genName(), lV = genName();
  const aV = genName(), vV = genName(), cfnsV = genName(), fnV = genName(), bufV = genName();
  const evV = genName(), pTblV = genName(), sSentinelV = genName(), hCallsV = genName();
  const wMtV = genName(), okSemV = genName(), semKV = genName();

  let bitCheck = '';
  if (target === 'lua53' || target === 'lua54' || target === 'lua55' || target === 'fivem') {
    bitCheck = `if ((15&1)~=1) or ((2|1)~=3) or ((5~5)~=0) or ((1<<3)~=8) or ((8>>3)~=1) or ((~0&4294967295)~=4294967295) or ((17//3)~=5) then ${detectVar}=true ${killV}() end `;
  } else if (target === 'luajit' || target === 'glua') {
    bitCheck = `if (bit.band(15,1)~=1) or (bit.bor(2,1)~=3) or (bit.bxor(5,5)~=0) or (bit.lshift(1,3)~=8) or (bit.rshift(8,3)~=1) or (bit.rol(1,1)~=2) or (bit.bnot(0)~=-1) then ${detectVar}=true ${killV}() end `;
  } else if (target === 'lua52' || target === 'luau' || target === 'roblox') {
    bitCheck = `if (bit32.band(15,1)~=1) or (bit32.bor(2,1)~=3) or (bit32.bxor(5,5)~=0) or (bit32.lshift(1,3)~=8) or (bit32.rshift(8,3)~=1) or (bit32.lrotate(1,1)~=2) or (bit32.bnot(0)~=0xFFFFFFFF) or (bit32.arshift(-16,2)~=0xFFFFFFFC) or (bit32.extract(0xABCD,4,8)~=0xBC) then ${detectVar}=true ${killV}() end `;
  }

  const parts = [
    `local ${susV}=0 `,
    `local ${spamV}=false `,
    `local ${killV} ${killV}=${killBody} `,
    `if (1/0~=math.huge) or (-1/0~=-math.huge) or (0/0==0/0) or (math.huge~=math.huge*2) or (math.huge+1~=math.huge) or (math.abs(-5)~=5) or (math.floor(3.7)~=3) or (math.ceil(3.2)~=4) or (1e308*10~=math.huge) then ${detectVar}=true ${killV}() end `,
    `if (type(1)~='number') or (type('')~='string') or (type(true)~='boolean') or (type({})~='table') or (type(function() end)~='function') or (type(nil)~='nil') then ${detectVar}=true ${killV}() end `,
    `if typeof and ((typeof(1)~='number') or (typeof('')~='string') or (typeof({})~='table')) then ${detectVar}=true ${killV}() end `,
    bitCheck,
    `if table.freeze and table.isfrozen then local ${tfV}={k=1} if table.isfrozen(${tfV}) then ${detectVar}=true ${killV}() end local ${retV}=table.freeze(${tfV}) if ${retV}~=${tfV} or not table.isfrozen(${tfV}) then ${detectVar}=true ${killV}() end local ${ok1V}=pcall(function() ${tfV}.k=2 end) if ${ok1V} then ${detectVar}=true ${killV}() end local ${ok2V}=pcall(function() ${tfV}.newk=3 end) if ${ok2V} then ${detectVar}=true ${killV}() end local ${ok3V}=pcall(function() table.insert(${tfV},4) end) if ${ok3V} then ${detectVar}=true ${killV}() end end `,
    `if table.clone then local ${srcV}={a=10,b=20} local ${clV}=table.clone(${srcV}) if ${clV}==${srcV} or ${clV}.a~=10 or ${clV}.b~=20 then ${detectVar}=true ${killV}() end end `,
    `if table.find then local ${arrV}={11,22,33} if table.find(${arrV},22)~=2 or table.find(${arrV},99)~=nil then ${detectVar}=true ${killV}() end end `,
    `if rawlen and (rawlen({1,2,3,4})~=4 or rawlen('hello')~=5) then ${detectVar}=true ${killV}() end `,
    `if rawequal and (not rawequal(123,123) or rawequal(123,456) or not rawequal('a','a')) then ${detectVar}=true ${killV}() end `,
    `do local ${lockV}=setmetatable({},{__metatable='protected'}) if getmetatable(${lockV})~='protected' then ${detectVar}=true ${killV}() end local ${okV}=pcall(setmetatable,${lockV},{}) if ${okV} then ${detectVar}=true ${killV}() end local ${mtTV}=setmetatable({},{__index={a=42}}) if ${mtTV}.a~=42 then ${detectVar}=true ${killV}() end rawset(${mtTV},'a',99) if rawget(${mtTV},'a')~=99 or ${mtTV}.a~=99 then ${detectVar}=true ${killV}() end local ${trapHitV}=false local ${mtOV}=setmetatable({},{__tostring=function() ${trapHitV}=true return ${tokCall} end}) if tostring(${mtOV})~=${tokCall} or not ${trapHitV} then ${detectVar}=true ${killV}() end end `,
    `if string.dump then local ${okV}=pcall(string.dump,print) if ${okV} then ${detectVar}=true ${killV}() end end `,
    `if debug and debug.gethook and debug.gethook()~=nil then ${detectVar}=true ${killV}() end `,
    `do local ${pTblV}={} local ${sSentinelV}={} local ${hCallsV}=0 ` +
    `local ${wMtV}=setmetatable(${pTblV},{__index=function(_,${semKV}) ${hCallsV}=${semKV} return ${sSentinelV} end,__metatable=false}) ` +
    `local ${okSemV}=(${wMtV}==${pTblV}) and (${hCallsV}==0) and (next({})==nil) and (rawget({1},1)==1) and (type(type)=='function') and (tonumber('1')==1) ` +
    `if ${okSemV} then ` +
    `${okSemV}=(${pTblV}[1]==${sSentinelV}) and (${hCallsV}==1) and (getmetatable(${pTblV})==false) and (rawset(${pTblV},1,${sSentinelV})==${pTblV}) and (rawget(${pTblV},1)==${sSentinelV}) ` +
    `end ` +
    `if not ${okSemV} then ${detectVar}=true ${killV}() end end `,
  ];

  if (level === 'full') {
    parts.push(`do local ${pOkV},${pMsgV}=pcall(function() error(${tokCall},0) end) if ${pOkV}~=false or ${pMsgV}~=${tokCall} then ${detectVar}=true ${killV}() end end `);
    parts.push(`do local ${f1V}=function() end local ${f2V}=function() end if tostring(${f1V})~=tostring(${f1V}) or tostring(${f1V})==tostring(${f2V}) then ${detectVar}=true ${killV}() end end `);
  }

  if (target === 'luau') {
    parts.push(
      `if debug and debug.info then ` +
      `do local ${cfV}=function() return 1 end local ${sV},${lV},${aV},${vV}=debug.info(${cfV},'slan') if ${sV}=='[C]' or ${lV}<1 or ${aV}~=0 or ${vV}~=false then ${detectVar}=true ${killV}() end end ` +
      `local ${cfnsV}={type,pcall,xpcall,error,setmetatable,getmetatable,rawget,rawset,select,tonumber,tostring,pairs,ipairs,next,string.byte,string.char,string.sub,string.len,string.find,table.insert,table.remove,table.concat,math.floor,math.ceil,math.abs,bit32.band,bit32.bxor,bit32.bor,bit32.lshift,bit32.rshift,coroutine.create,coroutine.resume,coroutine.yield,coroutine.status} ` +
      `for _,${fnV} in ipairs(${cfnsV}) do if debug.info(${fnV},'s')~='[C]' or debug.info(${fnV},'l')~=-1 then ${detectVar}=true ${killV}() end end ` +
      `if debug.getinfo then if debug.getinfo(pcall).what~='C' or debug.getinfo(type).what~='C' or debug.getinfo(setmetatable).what~='C' then ${detectVar}=true ${killV}() end end ` +
      `end `
    );
    parts.push(
      `if buffer and type(buffer)=='table' and buffer.create and buffer.readu8 and buffer.writeu8 then ` +
      `local ${bufV}=buffer.create(4) if buffer.len(${bufV})~=4 then ${detectVar}=true ${killV}() end buffer.writeu8(${bufV},0,137) buffer.writeu8(${bufV},1,99) if buffer.readu8(${bufV},0)~=137 or buffer.readu8(${bufV},1)~=99 then ${detectVar}=true ${killV}() end ` +
      `end `
    );
    parts.push(
      `do local ${evV}=(getfenv and getfenv(0)) or _ENV or _G or {} ` +
      `if rawget(${evV},'__DEBUG__') or rawget(${evV},'__BREAKPOINT__') or rawget(${evV},'__ATTACHED__') or rawget(${evV},'MobDebug') or rawget(${evV},'remdebug') or rawget(${evV},'ldb') or rawget(${evV},'BreakpointHook') then ${detectVar}=true ${killV}() end ` +
      `end `
    );
  } else if (target === 'luajit') {
    const ssvV = genName();
    parts.push(`if type(jit)~='table' or type(jit.version)~='string' or type(jit.os)~='string' or type(jit.arch)~='string' then ${detectVar}=true ${killV}() end `);
    parts.push(
      `if debug and debug.getinfo then ` +
      `do local ${cfV}=function() return 1 end local ${sV}=debug.getinfo(${cfV},'S').short_src local ${lV}=debug.getinfo(${cfV},'S').linedefined if ${sV}=='[C]' or ${sV}:sub(1,9)=='[builtin:' or ${lV}<1 then ${detectVar}=true ${killV}() end end ` +
      `local ${cfnsV}={type,pcall,xpcall,error,setmetatable,getmetatable,rawget,rawset,select,tonumber,tostring,pairs,ipairs,next,string.byte,string.char,string.sub,string.len,string.find,table.insert,table.remove,table.concat,math.floor,math.ceil,math.abs,coroutine.create,coroutine.resume,coroutine.yield,coroutine.status} ` +
      `for _,${fnV} in ipairs(${cfnsV}) do local ${ssvV}=debug.getinfo(${fnV},'S').short_src if ${ssvV}~='[C]' and ${ssvV}:sub(1,9)~='[builtin:' then ${detectVar}=true ${killV}() end end ` +
      `if debug.getinfo(pcall).what~='C' or debug.getinfo(type).what~='C' or debug.getinfo(setmetatable).what~='C' then ${detectVar}=true ${killV}() end ` +
      `end `
    );
    parts.push(
      `do local ${evV}=(getfenv and getfenv(0)) or _ENV or _G or {} ` +
      `if rawget(${evV},'__DEBUG__') or rawget(${evV},'__BREAKPOINT__') or rawget(${evV},'__ATTACHED__') or rawget(${evV},'MobDebug') or rawget(${evV},'remdebug') or rawget(${evV},'ldb') or rawget(${evV},'BreakpointHook') then ${detectVar}=true ${killV}() end ` +
      `end `
    );
  } else if (target === 'glua') {
    const ssvV = genName(), jverV = genName();
    parts.push(`if _VERSION~='Lua 5.1' then ${detectVar}=true ${killV}() end `);
    parts.push(
      `if type(jit)~='table' or type(jit.version)~='string' or type(jit.os)~='string' or type(jit.arch)~='string' then ${detectVar}=true ${killV}() end ` +
      `do local ${jverV}=jit.version if ${jverV}:sub(1,6)~='LuaJIT' then ${detectVar}=true ${killV}() end end `
    );
    parts.push(
      `if debug and debug.getinfo then ` +
      `do local ${cfV}=function() return 1 end local ${sV}=debug.getinfo(${cfV},'S').short_src local ${lV}=debug.getinfo(${cfV},'S').linedefined if ${sV}=='[C]' or ${lV}<1 then ${detectVar}=true ${killV}() end end ` +
      `local ${cfnsV}={pcall,xpcall,error,setmetatable,getmetatable,rawget,rawset,select,tonumber,tostring,pairs,ipairs,next,string.byte,string.char,string.sub,string.len,string.find,table.insert,table.remove,table.concat,math.floor,math.ceil,math.abs,coroutine.create,coroutine.resume,coroutine.yield,coroutine.status} ` +
      `for _,${fnV} in ipairs(${cfnsV}) do local ${ssvV}=debug.getinfo(${fnV},'S').short_src if ${ssvV}~='[C]' and ${ssvV}:sub(1,8)~='[builtin' then ${detectVar}=true ${killV}() end end ` +
      `if debug.getinfo(pcall).what~='C' or debug.getinfo(setmetatable).what~='C' then ${detectVar}=true ${killV}() end ` +
      `end `
    );
    parts.push(
      `do local ${evV}=(getfenv and getfenv(0)) or _ENV or _G or {} ` +
      `if rawget(${evV},'__DEBUG__') or rawget(${evV},'__BREAKPOINT__') or rawget(${evV},'__ATTACHED__') or rawget(${evV},'MobDebug') or rawget(${evV},'remdebug') or rawget(${evV},'ldb') or rawget(${evV},'BreakpointHook') then ${detectVar}=true ${killV}() end ` +
      `if rawget(${evV},'_R')~=nil then ${detectVar}=true ${killV}() end ` +
      `end `
    );
    parts.push(
      `if type(SERVER)~='boolean' or type(CLIENT)~='boolean' or (MENU_DLL~=nil and type(MENU_DLL)~='boolean') then ${detectVar}=true ${killV}() end ` +
      `if SERVER and CLIENT then ${detectVar}=true ${killV}() end ` +
      `if type(hook)~='table' or type(hook.Add)~='function' or type(hook.Call)~='function' or type(hook.Remove)~='function' then ${detectVar}=true ${killV}() end ` +
      `if type(timer)~='table' or type(timer.Create)~='function' or type(timer.Simple)~='function' or type(timer.Exists)~='function' then ${detectVar}=true ${killV}() end ` +
      `if type(net)~='table' or type(net.Start)~='function' or type(net.Receive)~='function' then ${detectVar}=true ${killV}() end ` +
      `if type(concommand)~='table' or type(concommand.Add)~='function' then ${detectVar}=true ${killV}() end ` +
      `if type(cvars)~='table' or type(cvars.AddChangeCallback)~='function' then ${detectVar}=true ${killV}() end ` +
      `if type(game)~='table' or type(game.SinglePlayer)~='function' or type(game.GetMap)~='function' then ${detectVar}=true ${killV}() end ` +
      `if type(util)~='table' or type(util.TraceLine)~='function' then ${detectVar}=true ${killV}() end ` +
      `if type(ents)~='table' or type(ents.GetAll)~='function' or type(ents.FindByClass)~='function' then ${detectVar}=true ${killV}() end ` +
      `if type(debug.getregistry)~='function' then ${detectVar}=true ${killV}() end `
    );
  } else if (target === 'lua51') {
    parts.push(`if _VERSION~='Lua 5.1' then ${detectVar}=true ${killV}() end `);
    parts.push(
      `if debug and debug.getinfo then ` +
      `do local ${cfV}=function() return 1 end local ${sV}=debug.getinfo(${cfV},'S').short_src local ${lV}=debug.getinfo(${cfV},'S').linedefined if ${sV}=='[C]' or ${lV}<1 then ${detectVar}=true ${killV}() end end ` +
      `local ${cfnsV}={type,pcall,xpcall,error,setmetatable,getmetatable,rawget,rawset,select,tonumber,tostring,pairs,ipairs,next,string.byte,string.char,string.sub,string.len,string.find,table.insert,table.remove,table.concat,math.floor,math.ceil,math.abs,coroutine.create,coroutine.resume,coroutine.yield,coroutine.status} ` +
      `for _,${fnV} in ipairs(${cfnsV}) do if debug.getinfo(${fnV},'S').short_src~='[C]' then ${detectVar}=true ${killV}() end end ` +
      `if debug.getinfo(pcall).what~='C' or debug.getinfo(type).what~='C' or debug.getinfo(setmetatable).what~='C' then ${detectVar}=true ${killV}() end ` +
      `end `
    );
    parts.push(
      `do local ${evV}=(getfenv and getfenv(0)) or _G or {} ` +
      `if rawget(${evV},'__DEBUG__') or rawget(${evV},'__BREAKPOINT__') or rawget(${evV},'__ATTACHED__') or rawget(${evV},'MobDebug') or rawget(${evV},'remdebug') or rawget(${evV},'ldb') or rawget(${evV},'BreakpointHook') then ${detectVar}=true ${killV}() end ` +
      `end `
    );
  } else if (target === 'fivem') {
    parts.push(`if _VERSION~='Lua 5.4' then ${detectVar}=true ${killV}() end `);
    parts.push(
      `if debug and debug.getinfo then ` +
      `do local ${cfV}=function() return 1 end local ${sV}=debug.getinfo(${cfV},'S').short_src local ${lV}=debug.getinfo(${cfV},'S').linedefined if ${sV}=='[C]' or ${lV}<1 then ${detectVar}=true ${killV}() end end ` +
      `local ${cfnsV}={type,pcall,xpcall,error,setmetatable,getmetatable,rawget,rawset,select,tonumber,tostring,pairs,ipairs,next,string.byte,string.char,string.sub,string.len,string.find,table.insert,table.remove,table.concat,math.floor,math.ceil,math.abs,coroutine.create,coroutine.resume,coroutine.yield,coroutine.status} ` +
      `for _,${fnV} in ipairs(${cfnsV}) do if debug.getinfo(${fnV},'S').short_src~='[C]' then ${detectVar}=true ${killV}() end end ` +
      `if debug.getinfo(pcall).what~='C' or debug.getinfo(type).what~='C' or debug.getinfo(setmetatable).what~='C' then ${detectVar}=true ${killV}() end ` +
      `end `
    );
    parts.push(
      `do local ${evV}=(getfenv and getfenv(0)) or _ENV or _G or {} ` +
      `if rawget(${evV},'__DEBUG__') or rawget(${evV},'__BREAKPOINT__') or rawget(${evV},'__ATTACHED__') or rawget(${evV},'MobDebug') or rawget(${evV},'remdebug') or rawget(${evV},'ldb') or rawget(${evV},'BreakpointHook') then ${detectVar}=true ${killV}() end ` +
      `end `
    );
    const dupV = genName(), rnV = genName(), gtV = genName();
    parts.push(
      `if type(IsDuplicityVersion)~='function' then ${detectVar}=true ${killV}() end ` +
      `do local ${dupV}=IsDuplicityVersion() if type(${dupV})~='boolean' then ${detectVar}=true ${killV}() end end ` +
      `if type(GetCurrentResourceName)~='function' then ${detectVar}=true ${killV}() end ` +
      `do local ${rnV}=GetCurrentResourceName() if type(${rnV})~='string' or #${rnV}==0 then ${detectVar}=true ${killV}() end end ` +
      `if type(GetInvokingResource)~='function' then ${detectVar}=true ${killV}() end ` +
      `do pcall(GetInvokingResource) end ` +
      `if type(GetGameTimer)~='function' then ${detectVar}=true ${killV}() end ` +
      `do local ${gtV}=GetGameTimer() if type(${gtV})~='number' then ${detectVar}=true ${killV}() end end ` +
      `if type(Citizen)~='table' then ${detectVar}=true ${killV}() end ` +
      `if type(Citizen.CreateThread)~='function' or type(Citizen.Wait)~='function' or type(Citizen.Await)~='function' or type(Citizen.InvokeNative)~='function' then ${detectVar}=true ${killV}() end ` +
      `if type(CreateThread)~='function' or type(Wait)~='function' or type(AddEventHandler)~='function' or type(RegisterNetEvent)~='function' or type(TriggerEvent)~='function' then ${detectVar}=true ${killV}() end ` +
      `if type(exports)~='table' then ${detectVar}=true ${killV}() end `
    );
  } else if (target === 'lua52' || target === 'lua53' || target === 'lua54' || target === 'lua55') {
    const verMap = { lua52: 'Lua 5.2', lua53: 'Lua 5.3', lua54: 'Lua 5.4', lua55: 'Lua 5.5' };
    const expectedVer = verMap[target];
    parts.push(`if _VERSION~='${expectedVer}' then ${detectVar}=true ${killV}() end `);
    parts.push(
      `if debug and debug.getinfo then ` +
      `do local ${cfV}=function() return 1 end local ${sV}=debug.getinfo(${cfV},'S').short_src local ${lV}=debug.getinfo(${cfV},'S').linedefined if ${sV}=='[C]' or ${lV}<1 then ${detectVar}=true ${killV}() end end ` +
      `local ${cfnsV}={type,pcall,xpcall,error,setmetatable,getmetatable,rawget,rawset,select,tonumber,tostring,pairs,ipairs,next,string.byte,string.char,string.sub,string.len,string.find,table.insert,table.remove,table.concat,math.floor,math.ceil,math.abs,coroutine.create,coroutine.resume,coroutine.yield,coroutine.status} ` +
      `for _,${fnV} in ipairs(${cfnsV}) do if debug.getinfo(${fnV},'S').short_src~='[C]' then ${detectVar}=true ${killV}() end end ` +
      `if debug.getinfo(pcall).what~='C' or debug.getinfo(type).what~='C' or debug.getinfo(setmetatable).what~='C' then ${detectVar}=true ${killV}() end ` +
      `end `
    );
    parts.push(
      `do local ${evV}=(getfenv and getfenv(0)) or _ENV or _G or {} ` +
      `if rawget(${evV},'__DEBUG__') or rawget(${evV},'__BREAKPOINT__') or rawget(${evV},'__ATTACHED__') or rawget(${evV},'MobDebug') or rawget(${evV},'remdebug') or rawget(${evV},'ldb') or rawget(${evV},'BreakpointHook') then ${detectVar}=true ${killV}() end ` +
      `end `
    );
  } else {
    const plrsV = genName(), runV = genName(), httpOkV = genName(), httpV = genName();
    const gOkV = genName(), gV = genName(), jOkV = genName(), jV = genName();
    const pV = genName(), v1V = genName(), v2V = genName(), cfInvV = genName();
    const invV = genName(), idV = genName(), uV = genName(), thV = genName();
    const pkgV = genName(), badGlobalsV = genName(), bgV = genName(), reqV = genName();
    const badModsV = genName(), bmV = genName(), resV = genName();

    const rbxExtraC = level === 'full'
      ? (
        `if debug.info(Instance.new,'s')~='[C]' or debug.info(Instance.new,'l')~=-1 or ` +
        `debug.info(game.GetService,'s')~='[C]' or debug.info(game.GetService,'l')~=-1 then ${detectVar}=true ${killV}() end `
      )
      : '';

    parts.push(`if (typeof==nil) or (game==nil) or (workspace==nil) or (Instance==nil) or (Enum==nil) or (Vector3==nil) or (CFrame==nil) or (task==nil) then ${detectVar}=true ${killV}() end `);
    parts.push(
      `if debug and debug.info then ` +
      `do local ${cfV}=function() return 1 end local ${sV},${lV}=debug.info(${cfV},'sl') if ${sV}=='[C]' or ${lV}<1 then ${detectVar}=true ${killV}() end end ` +
      `local ${cfnsV}={type,pcall,xpcall,error,setmetatable,getmetatable,rawget,rawset,select,tonumber,tostring,pairs,ipairs,next,string.byte,string.char,string.sub,string.len,table.insert,table.remove,table.concat,math.floor,math.abs,bit32.band,bit32.bxor} ` +
      `for _,${fnV} in ipairs(${cfnsV}) do if debug.info(${fnV},'s')~='[C]' or debug.info(${fnV},'l')~=-1 then ${detectVar}=true ${killV}() end end ` +
      `${rbxExtraC}` +
      `end `
    );
    parts.push(
      `if typeof(game)~=${encCall('Instance')} or game.ClassName~=${encCall('DataModel')} then ${detectVar}=true ${killV}() end ` +
      `if typeof(workspace)~=${encCall('Instance')} or workspace.ClassName~=${encCall('Workspace')} then ${detectVar}=true ${killV}() end `
    );
    parts.push(
      `do local ${plrsV}=game:GetService(${encCall('Players')}) if typeof(${plrsV})~=${encCall('Instance')} or ${plrsV}.ClassName~=${encCall('Players')} then ${detectVar}=true ${killV}() end ` +
      `local ${runV}=game:GetService(${encCall('RunService')}) if typeof(${runV})~=${encCall('Instance')} or ${runV}.ClassName~=${encCall('RunService')} then ${detectVar}=true ${killV}() end ` +
      `local ${httpOkV},${httpV}=pcall(game.GetService,game,${encCall('HttpService')}) ` +
      `if ${httpOkV} and ${httpV} then ` +
      `local ${gOkV},${gV}=pcall(function() return ${httpV}:GenerateGUID(false) end) if ${gOkV} and (type(${gV})~='string' or #${gV}<10) then ${detectVar}=true ${killV}() end ` +
      `local ${jOkV},${jV}=pcall(function() return ${httpV}:JSONDecode(${httpV}:JSONEncode({a=1})) end) if ${jOkV} and (${jV}==nil or ${jV}.a~=1) then ${detectVar}=true ${killV}() end ` +
      `end end `
    );
    parts.push(
      `do local ${ok1V},${pV}=pcall(Instance.new,${encCall('Part')}) ` +
      `if not ${ok1V} or typeof(${pV})~=${encCall('Instance')} or ${pV}.ClassName~=${encCall('Part')} then ${detectVar}=true ${killV}() end ` +
      `${pV}.Shape=Enum.PartType.Cylinder ${pV}.Position=Vector3.new(10,20,30) ${pV}.Size=Vector3.new(2,4,6) ` +
      `if ${pV}.Shape~=Enum.PartType.Cylinder or ${pV}.Position.X~=10 or ${pV}.Size.Y~=4 then ${detectVar}=true ${killV}() end ` +
      `${pV}:Destroy() end `
    );
    parts.push(
      `if (type(Vector3.new())~='userdata' and type(Vector3.new())~='vector') or typeof(Vector3.new())~='Vector3' then ${detectVar}=true ${killV}() end ` +
      `if type(CFrame.new())~='userdata' or typeof(CFrame.new())~='CFrame' then ${detectVar}=true ${killV}() end ` +
      `if type(Color3.new())~='userdata' or typeof(Color3.new())~='Color3' then ${detectVar}=true ${killV}() end ` +
      `if type(UDim2.new())~='userdata' or typeof(UDim2.new())~='UDim2' then ${detectVar}=true ${killV}() end ` +
      `do local ${v1V}=Vector3.new(1,2,3) local ${v2V}=Vector3.new(1.00001,2.00001,3.00001) if not ${v1V}:FuzzyEq(${v2V},0.001) or ${v1V}:FuzzyEq(Vector3.new(4,5,6),0.001) then ${detectVar}=true ${killV}() end end ` +
      `do local ${cfInvV}=CFrame.new(10,20,30) local ${invV}=${cfInvV}:Inverse() local ${idV}=${cfInvV}*${invV} if math.abs(${idV}.Position.X)>0.001 or math.abs(${idV}.Position.Y)>0.001 or math.abs(${idV}.Position.Z)>0.001 then ${detectVar}=true ${killV}() end end ` +
      `do local ${uV}=UDim2.fromOffset(10,5) if ${uV}.X.Offset~=10 or ${uV}.Y.Offset~=5 then ${detectVar}=true ${killV}() end end ` +
      `if Enum.PartType.Cylinder.Name~='Cylinder' or Enum.PartType.Cylinder.Value~=2 or tostring(Enum.PartType.Cylinder.EnumType)~='PartType' then ${detectVar}=true ${killV}() end `
    );
    parts.push(`do local ${thV}=task.spawn(function() end) task.cancel(${thV}) if type(${thV})~='thread' or typeof(${thV})~='thread' then ${detectVar}=true ${killV}() end end `);

    const badGlobalsList = [
      '__LUNE__', '__LUTE__', 'wally', 'rojo',
      'selene', 'darklua', 'remodel',
      'MobDebug', 'remdebug', 'ldb', 'BreakpointHook',
      '__BREAKPOINT__', '__DEBUG__', '__ATTACHED__',
    ];
    const badGlobalsExpr = `{${badGlobalsList.map(encCall).join(',')}}`;
    const badModsList = [
      '@lune/fs', '@lune/process', '@lune/net',
      '@lune/task', '@lune/luau', '@lune/roblox',
      '@lune/serde', '@lune/stdio', '@lune/datetime',
      '@lune/crypto',
      '@lute/fs', '@lute/net', '@lute/process',
      '@std/fs', '@std/net', '@std/process',
    ];
    const badModsExpr = `{${badModsList.map(encCall).join(',')}}`;

    parts.push(
      `do local ${pkgV}=package if type(${pkgV})=='table' then ` +
      `if rawget(${pkgV},${encCall('lune')}) or rawget(${pkgV},${encCall('lute')}) or rawget(${pkgV},${encCall('wally')}) or rawget(${pkgV},${encCall('rojo')}) then ${detectVar}=true ${killV}() end ` +
      `end end ` +
      `do local ${evV}=(getfenv and getfenv(0)) or _ENV or _G or {} ` +
      `local ${badGlobalsV}=${badGlobalsExpr} ` +
      `for _,${bgV} in ipairs(${badGlobalsV}) do if rawget(${evV},${bgV})~=nil then ${detectVar}=true ${killV}() end end ` +
      `end ` +
      `do local ${reqV}=require if type(${reqV})=='function' then ` +
      `local ${badModsV}=${badModsExpr} ` +
      `for _,${bmV} in ipairs(${badModsV}) do local ${okV},${resV}=pcall(${reqV},${bmV}) if ${okV} and ${resV}~=nil then ${susV}=${susV}+1 end end ` +
      `end end ` +
      `if ${susV}>0 then ${detectVar}=true ${killV}() end `
    );
  }

  if (target === 'luau' || target === 'roblox') {
    parts.push(
      `do if buffer and buffer.writebits and buffer.readbits then ` +
      `local ${bufV}=buffer.create(4) ` +
      `buffer.writebits(${bufV},0,5,19) buffer.writebits(${bufV},5,7,85) ` +
      `if buffer.readbits(${bufV},0,5)~=19 or buffer.readbits(${bufV},5,7)~=85 or (typeof and typeof(${bufV})~='buffer') then ${detectVar}=true ${killV}() end ` +
      `end end `
    );
    parts.push(
      `do local ${pOkV},${pMsgV}=xpcall(function() error({code=42}) end,function(e) return type(e)=='table' and e.code or -1 end) ` +
      `if ${pOkV}~=false or ${pMsgV}~=42 then ${detectVar}=true ${killV}() end end `
    );
    if (level === 'full') {
      parts.push(
        `do if debug and debug.info then ` +
        `local ${sV},${lV},_,${aV},${vV}=debug.info(print,'slnaf') ` +
        `if ${sV}~='[C]' or ${lV}~=-1 or ${aV}~=0 or ${vV}~=true then ${detectVar}=true ${killV}() end ` +
        `end end `
      );
    }
  }

  if (target === 'roblox') {
    parts.push(
      `do if vector and vector.create then ` +
      `local ${vV}=vector.create(3,4,0) ` +
      `if type(${vV})~='vector' or typeof(${vV})~='Vector3' or vector.magnitude(${vV})~=5 or vector.dot(vector.create(1,2,3),vector.create(4,-5,6))~=12 then ${detectVar}=true ${killV}() end ` +
      `end end `
    );
    parts.push(
      `do local ${aV}=Random.new(133742) ` +
      `if ${aV}:NextInteger(1,1000000)~=638848 or ${aV}:NextInteger(1,1000000)~=38600 or math.floor(${aV}:NextNumber()*1000000)~=674136 then ${detectVar}=true ${killV}() end end `
    );
    parts.push(
      `do local ${cfV}=CFrame.new(1,2,3)*CFrame.Angles(0,math.pi/2,0) ` +
      `local ${sV}=Color3.fromRGB(255,128,0) ` +
      `local ${f1V},${f2V},${lV}=${sV}:ToHSV() ` +
      `if math.round(${cfV}.LookVector.X*1000)~=-1000 or math.round(${cfV}.LookVector.Z*1000)~=0 or math.round(${f1V}*1000)~=84 or math.round(${f2V}*1000)~=1000 or math.round(${lV}*1000)~=1000 or BrickColor.new('Bright red').Number~=21 then ${detectVar}=true ${killV}() end end `
    );
  }

  const head = parts.slice(0, 3);
  const tail = parts.slice(3);
  rng.shuffle(tail);
  return [...head, ...tail].join('');
}

export function buildAntiTamperV3(seeds, rng, varK, encodeFn, detectVar = null, target = 'luau', level = 'full', outVars = null, atMeta = null) {
  if (level !== 'full' && level !== 'minimal' && level !== 'none') level = 'full';
  if (level === 'none') return '';
  if (target !== 'roblox') {
    return buildAntiTamperV2(seeds, rng, varK, encodeFn, detectVar, target, level);
  }

  function encCall(text) {
    const [enc, cid, s0, s2, s3] = encodeFn(text);
    return `${varK}("${enc}",1,${s0},${cid},${cid},${s2},${s3})`;
  }

  function xorConst(val) {
    const m = rng.randint(0x10000000, 0xFFFFFFFF);
    const x = ((val ^ m) >>> 0).toString(16);
    return `bit32.bxor(0x${x},0x${m.toString(16)})`;
  }

  const initA1 = rng.randint(0x10000000, 0xFFFFFFFF);
  const initA2 = rng.randint(0x10000000, 0xFFFFFFFF);
  const mulK = rng.randrange(0x10001, 0x1FFFFF, 2);
  const rotL = rng.randint(3, 29);
  const rotR = rng.randint(3, 29);
  const addK = rng.randint(0x10000000, 0xFFFFFFFF);
  const hashK1 = rng.randrange(0x10001, 0x1FFFFF, 2);
  const hashK2 = rng.randrange(0x10001, 0x1FFFFF, 2);
  const hashS1 = rng.randint(11, 19);
  const hashS2 = rng.randint(11, 19);
  const hashRl = rng.randint(3, 29);
  const finalMul = rng.randrange(0x1001, 0xFFFF, 2);

  function pyMul32(a, b) {
    return Math.imul(a >>> 0, b >>> 0) >>> 0;
  }

  function pyLrot(x, r) {
    x = x >>> 0;
    return ((x << r) | (x >>> (32 - r))) >>> 0;
  }

  function pyRrot(x, r) {
    x = x >>> 0;
    return ((x >>> r) | (x << (32 - r))) >>> 0;
  }

  let pyA1 = initA1 >>> 0;
  let pyA2 = initA2 >>> 0;

  function pyMix(v) {
    const n = v >>> 0;
    pyA1 = (pyA1 ^ n) >>> 0;
    pyA1 = pyMul32(pyLrot(pyA1, rotL), mulK);
    pyA2 = (((pyA2 + n + addK) >>> 0) ^ pyRrot(pyA1, rotR)) >>> 0;
  }

  function pyMixBytes(bs) {
    for (let idxB = 0; idxB < bs.length; idxB++) {
      pyMix(bs[idxB] * (idxB + 1 + 31));
    }
  }

  function pyStateHash(a, b) {
    let h = ((a >>> 0) ^ pyLrot(b, hashRl)) >>> 0;
    h = pyMul32(h ^ (h >>> hashS1), hashK1);
    h = pyMul32(h ^ (h >>> hashS2), hashK2);
    return (h ^ (h >>> 15)) >>> 0;
  }

  const ncItems = [
    ['print', 'print'], ['pcall', 'pcall'], ['xpcall', 'xpcall'], ['type', 'type'],
    ['typeof', 'typeof'], ['rawequal', 'rawequal'], ['rawget', 'rawget'], ['rawset', 'rawset'],
    ['rawlen', 'rawlen'], ['getmetatable', 'getmetatable'], ['setmetatable', 'setmetatable'],
    ['error', 'error'], ['select', 'select'], ['tonumber', 'tonumber'], ['tostring', 'tostring'],
    ['pairs', 'pairs'], ['ipairs', 'ipairs'], ['next', 'next'], ['newproxy', 'newproxy'],
    ['version', 'version'], ['gcinfo', 'gcinfo'], ['Instance.new', 'new'],
    ['Instance.fromExisting', 'fromExisting'], ['game.GetService', 'GetService'],
    ['game.IsA', 'IsA'], ['math.noise', 'noise'], ['buffer.writebits', 'writebits'],
    ['utf8.nfcnormalize', 'nfcnormalize'], ['coroutine.finally', 'finally'], ['coroutine.close', 'close'],
  ];

  const pcEntry = pyStateHash(initA1, initA2);
  for (const [, fnName] of ncItems) {
    pyMixBytes(Buffer.from(fnName, 'ascii'));
    pyMix(1);
  }
  const pcSt1 = pyStateHash(pyA1, pyA2);

  const v3ProbeStr = `${genName()}_${rng.randint(10000, 99999)}`;
  const v3ProbeBytes = Buffer.from(v3ProbeStr, 'utf8');
  const v3Sha256U32 = sha256(v3ProbeBytes).readUInt32LE(0);
  const v3Blake2bU32 = blake2b256(v3ProbeBytes).readUInt32LE(0);
  const v3Sha1U32 = sha1(v3ProbeBytes).readUInt32LE(0);
  const v3Md5U32 = md5(v3ProbeBytes).readUInt32LE(0);

  const v3Ts = rng.randint(1400000000, 1900000000);
  const v3Dt = new Date(v3Ts * 1000);
  const v3IsoBytes = Buffer.from(v3Dt.toISOString().slice(0, 19) + 'Z', 'ascii');
  const v3Ymd = v3Dt.getUTCFullYear() * 10000 + (v3Dt.getUTCMonth() + 1) * 100 + v3Dt.getUTCDate();

  const v3Hr = rng.randint(16, 240);
  const v3Hg = rng.randint(16, 240);
  const v3Hb = rng.randint(16, 240);
  const hex2 = (n) => n.toString(16).padStart(2, '0');
  const v3HexUpper = `#${hex2(v3Hr).toUpperCase()}${hex2(v3Hg).toUpperCase()}${hex2(v3Hb).toUpperCase()}`;
  const v3HexLower = Buffer.from(`${hex2(v3Hr)}${hex2(v3Hg)}${hex2(v3Hb)}`, 'ascii');

  const v3B1 = rng.randint(1, 31);
  const v3B2 = rng.randint(1, 127);
  const v3Pu = rng.randint(0x10000000, 0xFFFFFFFF);
  const v3BswIn = rng.randint(0x10000000, 0xFFFFFFFF);
  const bswBuf = Buffer.allocUnsafe(4);
  bswBuf.writeUInt32BE(v3BswIn >>> 0, 0);
  const v3BswOut = bswBuf.readUInt32LE(0);

  for (const val of [-217950, 333565, -1, -3, -75, 78125, 4, 125, 1500, 15000, 161803, 628319, 271828, 141421, 8, 20, v3BswOut, 0xFFFFFFAF]) {
    pyMix(val);
  }
  const pcSt2 = pyStateHash(pyA1, pyA2);

  for (const val of [0x54442D18, 0x400921FB, 0x54442D18, -1, -32767, v3B1, v3B2, v3Pu, 325, -123456]) {
    pyMix(val);
  }
  pyMixBytes(Buffer.from('XYZhi', 'ascii'));
  pyMix(7);
  pyMixBytes(Buffer.from([0x43, 0x61, 0x66, 0xc3, 0xa9]));
  pyMixBytes(Buffer.from([0x43, 0x61, 0x66, 0x65, 0xcc, 0x81]));
  pyMix(2);
  const pcSt3 = pyStateHash(pyA1, pyA2);

  pyMix(92);
  pyMixBytes(Buffer.from('47:ok', 'ascii'));
  pyMix(73);
  pyMix(43);
  const pcSt4 = pyStateHash(pyA1, pyA2);

  for (const val of [5, 12, 157080, 29042, 638848, 38600, 674136, 5359, 97940, -19470, 6, 5, 1, 4, 3, 2]) {
    pyMix(val);
  }
  const pcSt5 = pyStateHash(pyA1, pyA2);

  for (const val of [36423, 3981, 5000, 10000, -2500, 84, 1000, 1000, 18000, 46800, 90000]) {
    pyMix(val);
  }
  pyMixBytes(v3HexLower);
  for (const val of [21, 977375, 403200, -64137, 26910, 4000, 2000]) {
    pyMix(val);
  }
  pyMixBytes(v3IsoBytes);
  pyMix(v3Ymd);
  const pcSt6 = pyStateHash(pyA1, pyA2);

  for (const val of [10, 15, 13, 2, v3Sha256U32, 0xC7959B5E, v3Blake2bU32, v3Sha1U32, v3Md5U32, 128]) {
    pyMix(val);
  }
  pyMixBytes(Buffer.from('a%20b%26c%3D1%2B2', 'ascii'));
  const pcSt7 = pyStateHash(pyA1, pyA2);

  pyMix(6);
  pyMix(2);
  pyMixBytes(Buffer.from('Folder.Part', 'ascii'));
  const pcSt8 = pyStateHash(pyA1, pyA2);

  pyMix(255 * finalMul + 9);
  const expOut1 = pyA1 >>> 0;
  const expOut2 = pyA2 >>> 0;

  if (atMeta !== null && atMeta !== undefined) {
    atMeta.out1 = expOut1;
    atMeta.out2 = expOut2;
  }

  const tampV = genName(), tripV = genName(), mulV = genName(), shV = genName();
  const a1V = genName(), a2V = genName(), mixV = genName(), mixsV = genName();
  const poiV = genName(), pcV = genName(), mskV = genName(), stpV = genName(), dnV = genName();
  const setDet = detectVar ? `${detectVar}=true ` : '';

  const lockedS = encCall('The metatable is locked');
  const encSvcS = encCall('EncodingService');
  const twnSvcS = encCall('TweenService');
  const httpSvcS = encCall('HttpService');
  const runSvcS = encCall('RunService');
  const wsS = encCall('Workspace');
  const plrsS = encCall('Players');
  const dmS = encCall('DataModel');
  const spS = encCall('ServiceProvider');
  const wrS = encCall('WorldRoot');
  const pvS = encCall('PVInstance');
  const mdlS = encCall('Model');
  const fldS = encCall('Folder');
  const prtS = encCall('Part');
  const bpS = encCall('BasePart');
  const instS = encCall('Instance');
  const prbS = encCall('WeakRobloxProbe');
  const prbDynS = encCall(v3ProbeStr);
  const catS = encCall('WeakProbeCat');
  const attrS = encCall('TestAttr');
  const tagS = encCall('TestTag');

  const cSrcS = encCall('[C]');
  const slnafS = encCall('slnaf');
  const sigS = encCall('RBXScriptSignal');
  const connS = encCall('RBXScriptConnection');
  const stS = encCall('SharedTable');
  const cntS = encCall('Content');
  const v16S = encCall('Vector3int16');
  const fntS = encCall('Font');
  const boldS = encCall('Bold');
  const bredS = encCall('Bright red');
  const hexInS = encCall(v3HexUpper);
  const fpS = encCall('Folder.Part');
  const urlInS = encCall('a b&c=1+2');
  const uriS = encCall('rbxassetid://12345');
  const nplS = encCall('np_lock');
  const prokS = encCall('probe_ok');
  const okSufS = encCall('_ok');
  const step1S = encCall('step1');
  const doneS = encCall('done');
  const normS = encCall('normal');
  const deadS = encCall('dead');
  const fakeS = encCall('Fake');
  const jEmpS = encCall('[]');
  const jArrS = encCall('[10,20]');
  const ballS = encCall('Ball');
  const cntGS = encCall('count');
  const colGS = encCall('collect');
  const tVecS = encCall('vector');
  const tV3S = encCall('Vector3');
  const tUdS = encCall('userdata');
  const tTblS = encCall('table');
  const tThrS = encCall('thread');
  const tFnS = encCall('function');
  const tNumS = encCall('number');
  const tStrS = encCall('string');
  const tBlnS = encCall('boolean');
  const tNilS = encCall('nil');
  const tBufS = encCall('buffer');
  const abcdS = encCall('ABCD');
  const spF1S = encCall('<I4f');
  const spF2S = encCall('>i4c3z');
  const spF3S = encCall('>i4c3');
  const xyzS = encCall('XYZ');
  const hiS = encCall('hi');
  const verPatS = encCall('^%d+%.%d+');
  const okS = encCall('ok');
  const smS = encCall('SM');
  const v3AS = encCall('V3');
  const c3AS = encCall('C3');
  const nrAS = encCall('NR');
  const fOptS = encCall('f');
  const lOptS = encCall('l');
  const sChS = encCall('S');
  const mChS = encCall('M');
  const dChS = encCall('D');
  const colonS = encCall(':');

  const ncExpr = `{${ncItems.map(([fnRef, fnName]) => `{${fnRef},${encCall(fnName)}}`).join(',')}}`;
  const badGlobalsExpr = `{${[
    '__LUNE__', '__LUTE__', 'wally', 'rojo', 'selene', 'darklua', 'remodel',
    'MobDebug', 'remdebug', 'ldb', 'BreakpointHook', '__BREAKPOINT__', '__DEBUG__', '__ATTACHED__',
  ].map(encCall).join(',')}}`;
  const badModsExpr = `{${[
    '@lune/fs', '@lune/process', '@lune/net', '@lune/task', '@lune/luau',
    '@lune/roblox', '@lute/fs', '@std/fs',
  ].map(encCall).join(',')}}`;

  let finalGate;
  if (outVars) {
    const [out1V, out2V] = outVars;
    finalGate = (
      `if ${mskV}~=255 or ${stpV}~=9 or ${tampV} then ${poiV}() end ` +
      `${mixV}(${mskV}*${finalMul}+${stpV}) ` +
      `${out1V}=${a1V} ${out2V}=${a2V} ${dnV}=true `
    );
  } else {
    finalGate = (
      `if ${mskV}~=255 or ${stpV}~=9 or ${tampV} then ${poiV}() end ` +
      `${mixV}(${mskV}*${finalMul}+${stpV}) ` +
      `if ${a1V}~=${xorConst(expOut1)} or ${a2V}~=${xorConst(expOut2)} then ${poiV}() end ${dnV}=true `
    );
  }

  const branches = [
    (
      `if ${pcV}==${xorConst(pcSt4)} then ${mskV}=bit32.bor(${mskV},16) ` +
      `local v3=Vector3.new(1,2,3) local vc=vector.create(1,2,3) if type(v3)~=${tVecS} or typeof(v3)~=${tV3S} or not rawequal(v3,vc) then ${poiV}() end ` +
      `if Vector3.FromNormalId(Enum.NormalId.Top)~=Vector3.new(0,1,0) or Vector3.FromAxis(Enum.Axis.Z)~=Vector3.new(0,0,1) then ${poiV}() end ` +
      `local v34=vector.create(3,4,0) local mag=vector.magnitude(v34) local dot=vector.dot(vector.create(1,2,3),vector.create(4,-5,6)) local ang=math.round(vector.angle(vector.create(1,0,0),vector.create(0,1,0))*100000) ` +
      `if not v3:FuzzyEq(Vector3.new(1.00001,2.00001,3.00001),0.001) or v3:FuzzyEq(Vector3.new(4,5,6),0.001) or pcall(function() v3.X=9 end)~=false then ${poiV}() end ` +
      `local v16=Vector3int16.new(30000,-1000,42) if type(v16)~=${tUdS} or typeof(v16)~=${v16S} then ${poiV}() end ` +
      `local faces=Faces.new(Enum.NormalId.Top,Enum.NormalId.Front) local axes=Axes.new(Enum.Axis.X,Enum.Axis.Z) if not faces.Top or faces.Bottom or not faces.Front or not axes.X or axes.Y or not axes.Z then ${poiV}() end ` +
      `${mixV}(mag) ${mixV}(dot) ${mixV}(ang) ${mixV}(v16.X+v16.Y+v16.Z) ` +
      `local r1=Random.new(133742) local i1=r1:NextInteger(1,1000000) local i2=r1:NextInteger(1,1000000) local i3=math.floor(r1:NextNumber()*1000000) ` +
      `${mixV}(i1) ${mixV}(i2) ${mixV}(i3) ` +
      `local r2=Random.new(987654321) local uv=r2:NextUnitVector() local ux=math.round(uv.X*100000) local uy=math.round(uv.Y*100000) local uz=math.round(uv.Z*100000) ` +
      `local shuf={1,2,3,4,5,6} r2:Shuffle(shuf) ` +
      `${mixV}(ux) ${mixV}(uy) ${mixV}(uz) for _,sv in ipairs(shuf) do ${mixV}(sv) end ` +
      `${pcV}=${shV}(${a1V},${a2V}) `
    ),
    (
      `if ${pcV}==${xorConst(pcSt1)} then ${mskV}=bit32.bor(${mskV},2) ` +
      `local n1=math.round(math.noise(1.234,5.678,9.012)*1000000) local n2=math.round(math.noise(-0.37,2.71,-4.19)*1000000) ` +
      `local fm=math.fmod(-7,3) local mi,mf=math.modf(-3.75) local fr1,fr2=math.frexp(12.5) local ld=math.ldexp(0.78125,4) ` +
      `if math.round(2.5)~=3 or math.round(-2.5)~=-3 or (1/math.sign(-0.0))~=math.huge then ${poiV}() end ` +
      `if not math.isfinite(1) or not math.isinf(1/0) or not math.isnan(0/0) or not math.isnan(math.nan) then ${poiV}() end ` +
      `${mixV}(n1) ${mixV}(n2) ${mixV}(fm) ${mixV}(mi) ${mixV}(math.round(mf*100)) ${mixV}(math.round(fr1*100000)) ${mixV}(fr2) ${mixV}(math.round(ld*10)) ` +
      `${mixV}(math.round(math.lerp(10,30,0.25)*100)) ${mixV}(math.round(math.map(5,0,10,100,200)*100)) ${mixV}(math.round(math.phi*100000)) ${mixV}(math.round(math.tau*100000)) ${mixV}(math.round(math.e*100000)) ${mixV}(math.round(math.sqrt2*100000)) ` +
      `local clz=bit32.countlz(0x00F00000) local crz=bit32.countrz(0x00F00000) local bsw=bit32.byteswap(0x${(v3BswIn >>> 0).toString(16)}) local bre=bit32.replace(0xFFFFFFFF,0xA,4,4) ` +
      `if bit32.arshift(-16,2)~=0xFFFFFFFC or bit32.extract(0xABCD,4,8)~=0xBC then ${poiV}() end ` +
      `${mixV}(clz) ${mixV}(crz) ${mixV}(bsw) ${mixV}(bre) ` +
      `${pcV}=${shV}(${a1V},${a2V}) `
    ),
    (
      `if ${pcV}==${xorConst(pcSt7)} then ${mskV}=bit32.bor(${mskV},128) ` +
      `if typeof(game)~=${instS} or game.ClassName~=${dmS} or not game:IsA(${spS}) or game:IsA(${mdlS}) then ${poiV}() end ` +
      `if typeof(workspace)~=${instS} or workspace.ClassName~=${wsS} or not workspace:IsA(${wrS}) or not workspace:IsA(${pvS}) or not workspace:IsA(${mdlS}) then ${poiV}() end ` +
      `if not rawequal(workspace,game:GetService(${wsS})) or not rawequal(game:GetService(${plrsS}),game:FindFirstChildOfClass(${plrsS})) then ${poiV}() end ` +
      `if not rawequal(game.IsA,workspace.IsA) or not rawequal(game.FindFirstChild,workspace.FindFirstChild) then ${poiV}() end ` +
      `local rs=game:GetService(${runSvcS}) if typeof(rs)~=${instS} or rs.ClassName~=${runSvcS} or (rs:IsClient() and rs:IsServer()) then ${poiV}() end ` +
      `if type(version())~=${tStrS} or string.match(version(),${verPatS})==nil then ${poiV}() end ` +
      `local pt_items=Enum.PartType:GetEnumItems() if Enum.PartType:FromValue(2)~=Enum.PartType.Cylinder or Enum.PartType:FromName(${ballS})~=Enum.PartType.Ball then ${poiV}() end ` +
      `${mixV}(#pt_items) ${mixV}(Enum.PartType:FromValue(2).Value) ` +
      `local f1=Instance.new(${fldS}) local f2=Instance.new(${fldS}) local p1=Instance.new(${prtS}) p1.Parent=f1 ` +
      `if not rawequal(f1.Destroy,f2.Destroy) or f1:FindFirstChildWhichIsA(${bpS})~=p1 or not p1:IsDescendantOf(f1) or p1:IsDescendantOf(game) then ${poiV}() end ` +
      `if f1:GetFullName()~=${fldS} or p1:GetFullName()~=${fpS} then ${poiV}() end ${mixsV}(p1:GetFullName()) ` +
      `f1:SetAttribute(${attrS},42) f1:SetAttribute(${v3AS},Vector3.new(1,2,3)) f1:SetAttribute(${c3AS},Color3.fromRGB(10,20,30)) f1:SetAttribute(${nrAS},NumberRange.new(2,8)) f1:AddTag(${tagS}) ` +
      `local f3=Instance.fromExisting(f1) if f3:GetAttribute(${attrS})~=42 or not f3:HasTag(${tagS}) then ${poiV}() end ` +
      `local cl1=f1:Clone() if cl1:FindFirstChild(${prtS})==nil or cl1:GetAttribute(${v3AS})~=Vector3.new(1,2,3) then ${poiV}() end ` +
      `p1.Archivable=false local cl2=f1:Clone() if cl2:FindFirstChild(${prtS})~=nil then ${poiV}() end ` +
      `local sig=f1.AttributeChanged local conn=sig:Connect(function() end) if typeof(sig)~=${sigS} or typeof(conn)~=${connS} or conn.Connected~=true then ${poiV}() end ` +
      `conn:Disconnect() if conn.Connected~=false or pcall(function() f1.Parent=p1 end)~=false or pcall(function() f1.Parent=f1 end)~=false then ${poiV}() end ` +
      `cl1:Destroy() cl2:Destroy() f1:Destroy() f2:Destroy() f3:Destroy() ` +
      `if pcall(Instance.new,${dmS})~=false or pcall(Instance.new,${bpS})~=false or pcall(function() game.ClassName=${fakeS} end)~=false then ${poiV}() end ` +
      `if pcall(function() return game.__NoSuchProp991 end)~=false or pcall(function() return workspace.__NoSuchProp991 end)~=false or pcall(function() return Vector3.new().__NoSuchProp991 end)~=false or pcall(function() return CFrame.new().__NoSuchProp991 end)~=false or pcall(function() return Enum.Material.__NoSuchEnum991 end)~=false then ${poiV}() end ` +
      `local locked_objs={game,Vector3.new(),CFrame.new(),Color3.new(),UDim2.new(),Random.new(1),DateTime.now(),SharedTable.new(),Enum,Enum.Material.Plastic} ` +
      `for _,obj in ipairs(locked_objs) do if getmetatable(obj)~=${lockedS} then ${poiV}() end end ` +
      `local env=(getfenv and getfenv(0)) or _ENV or _G or {} local bad_g=${badGlobalsExpr} for _,bg in ipairs(bad_g) do if rawget(env,bg)~=nil then ${poiV}() end end ` +
      `if type(require)==${tFnS} then local bad_m=${badModsExpr} for _,bm in ipairs(bad_m) do local okm,mod=pcall(require,bm) if okm and mod~=nil then ${poiV}() end end end ` +
      `${pcV}=${shV}(${a1V},${a2V}) `
    ),
    (
      `if ${pcV}==${xorConst(pcEntry)} then ${mskV}=bit32.bor(${mskV},1) ` +
      `if type(1)~=${tNumS} or type('')~=${tStrS} or type(true)~=${tBlnS} or type({})~=${tTblS} or type(function() end)~=${tFnS} or type(nil)~=${tNilS} then ${poiV}() end ` +
      `if typeof==nil or typeof(1)~=${tNumS} or typeof('')~=${tStrS} or typeof({})~=${tTblS} then ${poiV}() end ` +
      `if game==nil or workspace==nil or Instance==nil or Enum==nil or Vector3==nil or CFrame==nil or task==nil then ${poiV}() end ` +
      `if string.dump~=nil or (debug and debug.gethook and debug.gethook()~=nil) or debug==nil or type(debug.info)~=${tFnS} then ${poiV}() end ` +
      `local l3,l2,l1 l3=function(ex) return debug.info(0,${fOptS})==debug.info and debug.info(1,${fOptS})==l3 and debug.info(2,${fOptS})==l2 and debug.info(3,${fOptS})==l1 and l3==ex and debug.info(l1,'a')==1 and debug.info(l2,'a')==1 and debug.info(l3,'a')==1 end ` +
      `l2=function(ex) return l3(ex) end l1=function(ex) return l2(ex) end ` +
      `if not l1(l3) or debug.info(${mixV},${lOptS})<=0 or debug.info(${mulV},${lOptS})<=0 then ${poiV}() end ` +
      `local nc=${ncExpr} ` +
      `for _,it in ipairs(nc) do local s,l,n,a,v=debug.info(it[1],${slnafS}) if s~=${cSrcS} or l~=-1 or n~=it[2] or a~=0 or v~=true then ${poiV}() end ${mixsV}(n) ${mixV}(a*17+(v and 1 or 0)) end ` +
      `local flibs={math,string,table,bit32,buffer,vector,utf8,coroutine} for _,lib in ipairs(flibs) do if type(lib)~=${tTblS} or not table.isfrozen(lib) then ${poiV}() end end ` +
      `local sent={code=7331} local okp,errp=pcall(error,sent,0) if okp~=false or not rawequal(errp,sent) then ${poiV}() end ` +
      `local okx,r1x,r2x=xpcall(function() error(sent) end,function(e) return e,999 end) if okx~=false or not rawequal(r1x,sent) or r2x~=nil then ${poiV}() end ` +
      `if pcall(setfenv,print,{})~=false or pcall(collectgarbage,${colGS})~=false then ${poiV}() end ` +
      `local okgc,gcv=pcall(collectgarbage,${cntGS}) if not okgc or type(gcv)~=${tNumS} or gcv<=0 then ${poiV}() end ` +
      `${pcV}=${shV}(${a1V},${a2V}) `
    ),
    (
      `if ${pcV}==${xorConst(pcSt6)} then ${mskV}=bit32.bor(${mskV},64) ` +
      `local st=SharedTable.new({a=10,k=4}) local inc=SharedTable.increment(st,'a',5) SharedTable.update(st,'k',function(old) return (old or 0)*3+1 end) local sz=SharedTable.size(st) ` +
      `if type(st)~=${tUdS} or typeof(st)~=${stS} then ${poiV}() end ` +
      `local stf=SharedTable.cloneAndFreeze(st,true) if not SharedTable.isFrozen(stf) or pcall(function() stf.a=1 end)~=false then ${poiV}() end ` +
      `${mixV}(inc) ${mixV}(st.a) ${mixV}(st.k) ${mixV}(sz) ` +
      `local cnt=Content.fromUri(${uriS}) if typeof(cnt)~=${cntS} or cnt.Uri~=${uriS} then ${poiV}() end ` +
      `local enc=game:GetService(${encSvcS}) local emsg=buffer.fromstring(${prbS}) local edyn=buffer.fromstring(${prbDynS}) ` +
      `local hs=enc:ComputeBufferHash(edyn,Enum.HashAlgorithm.Sha256) local hb3=enc:ComputeBufferHash(emsg,Enum.HashAlgorithm.Blake3) local hb2=enc:ComputeBufferHash(edyn,Enum.HashAlgorithm.Blake2b) local hs1=enc:ComputeBufferHash(edyn,Enum.HashAlgorithm.Sha1) local hm5=enc:ComputeBufferHash(edyn,Enum.HashAlgorithm.Md5) ` +
      `if buffer.len(hs)~=32 or buffer.len(hb3)~=32 or buffer.len(hm5)~=16 then ${poiV}() end ` +
      `local b64=enc:Base64Encode(emsg) if buffer.tostring(enc:Base64Decode(b64))~=${prbS} then ${poiV}() end ` +
      `local comp=enc:CompressBuffer(buffer.fromstring(string.rep(${abcdS},32)),Enum.CompressionAlgorithm.Zstd) local decomp=enc:DecompressBuffer(comp,Enum.CompressionAlgorithm.Zstd) ` +
      `${mixV}(buffer.readu32(hs,0)) ${mixV}(buffer.readu32(hb3,0)) ${mixV}(buffer.readu32(hb2,0)) ${mixV}(buffer.readu32(hs1,0)) ${mixV}(buffer.readu32(hm5,0)) ${mixV}(#buffer.tostring(decomp)) ` +
      `local http=game:GetService(${httpSvcS}) local url=http:UrlEncode(${urlInS}) ` +
      `if http:JSONEncode({})~=${jEmpS} or http:JSONEncode({10,20})~=${jArrS} then ${poiV}() end ` +
      `local jdec=http:JSONDecode(http:JSONEncode({k=42})) if type(jdec)~=${tTblS} or jdec.k~=42 or #http:GenerateGUID(false)<32 then ${poiV}() end ` +
      `${mixsV}(url) ${pcV}=${shV}(${a1V},${a2V}) `
    ),
    (
      `if ${pcV}==${xorConst(pcSt3)} then ${mskV}=bit32.bor(${mskV},8) ` +
      `local tf=table.freeze({a=10,b=20}) if not table.isfrozen(tf) or pcall(function() tf.a=99 end)~=false then ${poiV}() end ` +
      `local tc=table.clone(tf) if tc==tf or table.isfrozen(tc) then ${poiV}() end tc.a=99 if tc.a~=99 or table.find({11,22,33},22)~=2 then ${poiV}() end ` +
      `local lt={} local lo=setmetatable({},{__metatable=lt}) if not rawequal(getmetatable(lo),lt) or pcall(setmetatable,lo,{})~=false then ${poiV}() end ` +
      `local isum=0 local iobj=setmetatable({10,20,30},{__iter=function(self) local i=0 return function() i+=1 if self[i] then return i,self[i]*2 end end end}) ` +
      `for k,v in iobj do isum+=k+v end if isum~=126 then ${poiV}() end ` +
      `local dobj=setmetatable({v=47},{__idiv=function(a,b) return math.floor(a.v/b)*10+(a.v%b) end,__concat=function(a,b) return tostring(a.v)..${colonS}..tostring(b) end}) ` +
      `local dres=dobj//5 local cres=dobj..${okS} ${mixV}(dres) ${mixsV}(cres) ` +
      `local np=newproxy(true) local mt=getmetatable(np) mt.__len=function() return 73 end mt.__call=function(_,x) return x*3+1 end mt.__index=function(_,k) return k..${okSufS} end mt.__metatable=${nplS} ` +
      `local nplen=#np local npcall=np(14) if type(np)~=${tUdS} or typeof(np)~=${tUdS} or np.probe~=${prokS} or getmetatable(np)~=${nplS} then ${poiV}() end ` +
      `${mixV}(nplen) ${mixV}(npcall) ` +
      `local iym=coroutine.isyieldable() local iyp pcall(function() iyp=coroutine.isyieldable() end) local iyx xpcall(function() iyx=coroutine.isyieldable() end,function() end) ` +
      `if not iym or not iyp or not iyx then ${poiV}() end ` +
      `local mco=coroutine.running() local nst local cob=coroutine.create(function() nst=coroutine.status(mco) end) coroutine.resume(cob) ` +
      `if nst~=${normS} or coroutine.status(cob)~=${deadS} then ${poiV}() end ` +
      `local fhit=0 local cofin=coroutine.create(function() coroutine.yield(${step1S}) return ${doneS} end) coroutine.finally(cofin,function() fhit+=1 end) ` +
      `local okcf,vcf=coroutine.resume(cofin) if not okcf or vcf~=${step1S} or fhit~=0 then ${poiV}() end coroutine.close(cofin) if fhit~=1 or coroutine.status(cofin)~=${deadS} then ${poiV}() end ` +
      `local ccat local cocat=coroutine.create(function() debug.setmemorycategory(${catS}) ccat=debug.getmemorycategory() end) coroutine.resume(cocat) ` +
      `if ccat~=${catS} or debug.getmemorycategory()==${catS} then ${poiV}() end ` +
      `local sseq='' local th=task.spawn(function() sseq..=${sChS} end) sseq..=${mChS} if sseq~=${smS} or type(th)~=${tThrS} or typeof(th)~=${tThrS} then ${poiV}() end task.cancel(th) ` +
      `local dseq='' local thd=task.defer(function() dseq..=${dChS} end) dseq..=${mChS} if dseq~=${mChS} or typeof(thd)~=${tThrS} then ${poiV}() end task.cancel(thd) ` +
      `${pcV}=${shV}(${a1V},${a2V}) `
    ),
    (
      `if ${pcV}==${xorConst(pcSt8)} then ` +
      `${finalGate}`
    ),
    (
      `if ${pcV}==${xorConst(pcSt2)} then ${mskV}=bit32.bor(${mskV},4) ` +
      `local b=buffer.create(8) if typeof(b)~=${tBufS} or getmetatable(b)~=nil then ${poiV}() end buffer.writef64(b,0,math.pi) ` +
      `local lo32=buffer.readu32(b,0) local hi32=buffer.readu32(b,4) ` +
      `buffer.copy(b,1,b,0,4) local ov32=buffer.readu32(b,1) ` +
      `local b4=buffer.create(4) buffer.writeu8(b4,0,0xFF) buffer.writeu16(b4,2,0x8001) local i8v=buffer.readi8(b4,0) local i16v=buffer.readi16(b4,2) ` +
      `local bb=buffer.create(4) buffer.writebits(bb,0,5,${v3B1}) buffer.writebits(bb,5,7,${v3B2}) local b1=buffer.readbits(bb,0,5) local b2=buffer.readbits(bb,5,7) ` +
      `${mixV}(lo32) ${mixV}(hi32) ${mixV}(ov32) ${mixV}(i8v) ${mixV}(i16v) ${mixV}(b1) ${mixV}(b2) ` +
      `local sp1=string.pack(${spF1S},0x${(v3Pu >>> 0).toString(16)},3.25) local pu,pf=string.unpack(${spF1S},sp1) local sp2=string.pack(${spF2S},-123456,${xyzS},${hiS}) local s1,s2,s3=string.unpack(${spF2S},sp2) ` +
      `${mixV}(pu) ${mixV}(math.round(pf*100)) ${mixV}(s1) ${mixsV}(s2..s3) ${mixV}(string.packsize(${spF3S})) ` +
      `local nfc=utf8.nfcnormalize('Cafe\\204\\129') local nfd=utf8.nfdnormalize('Caf\\195\\169') ` +
      `local gc=0 for _ in utf8.graphemes('a\\204\\129b') do gc+=1 end local ulen,ubad=utf8.len('abc\\255def') if ulen~=nil or ubad~=4 then ${poiV}() end ` +
      `${mixsV}(nfc) ${mixsV}(nfd) ${mixV}(gc) ${pcV}=${shV}(${a1V},${a2V}) `
    ),
    (
      `if ${pcV}==${xorConst(pcSt5)} then ${mskV}=bit32.bor(${mskV},32) ` +
      `local cf=CFrame.fromAxisAngle(Vector3.new(1,2,3).Unit,1.25) local comps={cf:GetComponents()} local c4=math.round(comps[4]*100000) local c9=math.round(comps[9]*100000) ` +
      `if #comps~=12 then ${poiV}() end ` +
      `local cfe=CFrame.fromEulerAngles(0.5,1.0,-0.25,Enum.RotationOrder.YXZ) local rx,ry,rz=cfe:ToEulerAngles(Enum.RotationOrder.YXZ) local erx=math.round(rx*10000) local ery=math.round(ry*10000) local erz=math.round(rz*10000) ` +
      `local look=CFrame.lookAt(Vector3.new(0,0,0),Vector3.new(3,0,4)) if math.round(look.LookVector.X*10000)~=6000 or math.round(look.LookVector.Z*10000)~=8000 then ${poiV}() end ` +
      `${mixV}(c4) ${mixV}(c9) ${mixV}(erx) ${mixV}(ery) ${mixV}(erz) ` +
      `local c3=Color3.fromRGB(255,128,0) local h,s,val=c3:ToHSV() local hh=math.round(h*1000) local ss=math.round(s*1000) local vv=math.round(val*1000) ` +
      `local chsv=Color3.fromHSV(0.6,0.8,0.9) local hr=math.round(chsv.R*100000) local hg=math.round(chsv.G*100000) local hb=math.round(chsv.B*100000) ` +
      `local hex=Color3.fromHex(${hexInS}):ToHex() local bc=BrickColor.new(${bredS}).Number ` +
      `${mixV}(hh) ${mixV}(ss) ${mixV}(vv) ${mixV}(hr) ${mixV}(hg) ${mixV}(hb) ${mixsV}(hex) ${mixV}(bc) ` +
      `local ts=game:GetService(${twnSvcS}) local te=math.round(ts:GetValue(0.37,Enum.EasingStyle.Elastic,Enum.EasingDirection.Out)*1000000) local tb=math.round(ts:GetValue(0.42,Enum.EasingStyle.Bounce,Enum.EasingDirection.InOut)*1000000) local tk=math.round(ts:GetValue(0.25,Enum.EasingStyle.Back,Enum.EasingDirection.In)*1000000) ` +
      `${mixV}(te) ${mixV}(tb) ${mixV}(tk) ` +
      `local pp=PhysicalProperties.new(Enum.Material.Granite) local pd=math.round(pp.Density*10000) local pf=math.round(pp.Friction*10000) local pe=math.round(pp.Elasticity*10000) ` +
      `${mixV}(pd) ${mixV}(pf) ${mixV}(pe) ` +
      `local dt=DateTime.fromUnixTimestamp(${v3Ts}) local iso=dt:ToIsoDate() local utc=dt:ToUniversalTime() ` +
      `${mixsV}(iso) ${mixV}(utc.Year*10000+utc.Month*100+utc.Day) ` +
      `local ud=UDim2.new(0.25,10,0.5,-20):Lerp(UDim2.new(0.75,30,1.0,20),0.5) local rect=Rect.new(10,20,50,80) local ray=Ray.new(Vector3.new(0,0,0),Vector3.new(0,10,0)) local reg=Region3.new(Vector3.new(-2,0,1),Vector3.new(4,8,7)) local fnt=Font.fromEnum(Enum.Font.GothamBold) ` +
      `if ud.X.Scale~=0.5 or ud.X.Offset~=20 or rect.Width~=40 or ray:Distance(Vector3.new(3,5,4))~=5 or reg.Size~=Vector3.new(6,8,6) or typeof(fnt)~=${fntS} or fnt.Weight.Name~=${boldS} then ${poiV}() end ` +
      `${pcV}=${shV}(${a1V},${a2V}) `
    ),
  ];

  rng.shuffle(branches);
  const bodyChain = branches[0] + branches.slice(1).map((b) => 'else' + b).join('');

  return (
    `do local ${tampV}=false ` +
    `local function ${tripV}() ${tampV}=true ${setDet}while true do error('',0) end end ` +
    `local function ${mulV}(a,b) local al=bit32.band(a,0xFFFF) local ah=bit32.rshift(a,16) local bl=bit32.band(b,0xFFFF) local bh=bit32.rshift(b,16) local lo=al*bl local mid=((ah*bl)+(al*bh))%65536 return (lo+mid*65536)%4294967296 end ` +
    `local function ${shV}(a,b) local h=bit32.bxor(a,bit32.lrotate(b,${hashRl})) h=${mulV}(bit32.bxor(h,bit32.rshift(h,${hashS1})),${hashK1}) h=${mulV}(bit32.bxor(h,bit32.rshift(h,${hashS2})),${hashK2}) return bit32.bxor(h,bit32.rshift(h,15)) end ` +
    `local ${a1V}=${xorConst(initA1)} local ${a2V}=${xorConst(initA2)} ` +
    `local function ${mixV}(v) local n=math.floor(tonumber(v) or 0)%4294967296 ${a1V}=bit32.bxor(${a1V},n) ${a1V}=${mulV}(bit32.lrotate(${a1V},${rotL}),${mulK}) ${a2V}=bit32.bxor((${a2V}+n+${xorConst(addK)})%4294967296,bit32.rrotate(${a1V},${rotR})) end ` +
    `local function ${mixsV}(s) for i=1,#s do ${mixV}(string.byte(s,i)*(i+31)) end end ` +
    `local function ${poiV}() ${a1V}=bit32.bxor(${a1V},${xorConst(0xDEADC0DE)}) ${a2V}=bit32.bxor(${a2V},${xorConst(0xBADF00D5)}) ${tripV}() end ` +
    `local ${pcV}=${shV}(${a1V},${a2V}) local ${mskV}=0 local ${stpV}=0 local ${dnV}=false ` +
    `while not ${dnV} do ${stpV}+=1 if ${stpV}>16 then ${poiV}() end ` +
    `${bodyChain}` +
    `else ${poiV}() end end end `
  );
}

export function buildAntiTamper(seeds, rng, varK, encodeFn, detectVar = null, level = 'full', version = 'v3', target = 'luau', outVars = null, atMeta = null) {
  if (version === 'v1') {
    return buildAntiTamperV1(seeds, rng, varK, encodeFn, detectVar, level);
  }
  if (version === 'v3') {
    return buildAntiTamperV3(seeds, rng, varK, encodeFn, detectVar, target, level, outVars, atMeta);
  }
  return buildAntiTamperV2(seeds, rng, varK, encodeFn, detectVar, target, level);
}

export function buildRuntimeFooter(varQ, varG) {
  return 'end)(getfenv and getfenv() or _ENV,table.unpack or unpack,{},{},nil,{}) end)(...)';
}
