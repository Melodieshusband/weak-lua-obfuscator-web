import fs from 'node:fs';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { Obfuscator } from './obfuscator.js';
import { WEAK_VERSION } from './codegen.js';

async function main() {
    const rawArgs = process.argv.slice(2);
    const forceVm = rawArgs.includes('--vm');
    const forceFold = rawArgs.includes('--fold');
    const hideVmSource = rawArgs.includes('--hide-vm-source');
    const noHmac = rawArgs.includes('--no-hmac');

    const cffFull = rawArgs.includes('--cff') || rawArgs.includes('--cff-full') || rawArgs.includes('--cff-v2');
    const cffLegacy = rawArgs.includes('--cff-legacy') || rawArgs.includes('--cff-v1');
    const cffNone = rawArgs.includes('--no-cff');

    const atNone = rawArgs.includes('--no-anti-tamper');
    const atMinimal = rawArgs.includes('--minimal-anti-tamper');
    const atFull = rawArgs.includes('--full-anti-tamper');
    const atV1 = rawArgs.includes('--at-v1');
    const atV2 = rawArgs.includes('--at-v2');
    const atV3 = rawArgs.includes('--at-v3');

    const atVersion = atV1 ? 'v1' : (atV2 ? 'v2' : 'v3');

    const targetNames = [];
    const targetFlags = {
        '--luau': 'luau',
        '--roblox': 'roblox',
        '--luajit': 'luajit',
        '--lua51': 'lua51',
        '--lua5.1': 'lua51',
        '--lua52': 'lua52',
        '--lua5.2': 'lua52',
        '--lua53': 'lua53',
        '--lua5.3': 'lua53',
        '--lua54': 'lua54',
        '--lua5.4': 'lua54',
        '--lua55': 'lua55',
        '--lua5.5': 'lua55',
        '--fivem': 'fivem',
        '--glua': 'glua',
        '--gmod': 'glua',
    };

    const aliasMap = {
        luau: 'luau',
        roblox: 'roblox',
        luajit: 'luajit',
        jit: 'luajit',
        lua51: 'lua51',
        'lua5.1': 'lua51',
        '5.1': 'lua51',
        '51': 'lua51',
        lua52: 'lua52',
        'lua5.2': 'lua52',
        '5.2': 'lua52',
        '52': 'lua52',
        lua53: 'lua53',
        'lua5.3': 'lua53',
        '5.3': 'lua53',
        '53': 'lua53',
        lua54: 'lua54',
        'lua5.4': 'lua54',
        '5.4': 'lua54',
        '54': 'lua54',
        lua55: 'lua55',
        'lua5.5': 'lua55',
        '5.5': 'lua55',
        '55': 'lua55',
        fivem: 'fivem',
        cfx: 'fivem',
        cfxlua: 'fivem',
        redm: 'fivem',
        glua: 'glua',
        gmod: 'glua',
        garrysmod: 'glua',
    };

    const posArgs = [];
    let i = 0;
    while (i < rawArgs.length) {
        const a = rawArgs[i];
        if (Object.prototype.hasOwnProperty.call(targetFlags, a)) {
            targetNames.push(targetFlags[a]);
            i += 1;
        } else if (a.startsWith('--target=')) {
            const tval = a.slice('--target='.length).trim().toLowerCase();
            if (Object.prototype.hasOwnProperty.call(aliasMap, tval)) {
                targetNames.push(aliasMap[tval]);
            } else {
                console.log(`[!] Unknown target: ${tval}`);
                process.exit(1);
            }
            i += 1;
        } else if (a === '--target') {
            if (i + 1 < rawArgs.length) {
                const tval = rawArgs[i + 1].trim().toLowerCase();
                if (Object.prototype.hasOwnProperty.call(aliasMap, tval)) {
                    targetNames.push(aliasMap[tval]);
                } else {
                    console.log(`[!] Unknown target: ${tval}`);
                    process.exit(1);
                }
                i += 2;
            } else {
                console.log('[!] Missing target name after --target');
                process.exit(1);
            }
        } else if (a.startsWith('--')) {
            i += 1;
        } else {
            posArgs.push(a);
            i += 1;
        }
    }

    if (targetNames.length > 1) {
        console.log(`[!] Conflicting target flags specified: ${targetNames.join(', ')}`);
        process.exit(1);
    }

    const atTarget = targetNames.length > 0 ? targetNames[0] : 'luau';

    if (posArgs.length === 0) {
        console.log('Usage: node main.js <input.lua> [output.lua] [--vm | --fold] [anti-tamper flags] [target flags]');
        console.log('Modes:');
        console.log('  --vm                     Use VM bytecode (default)');
        console.log('  --fold                   Use string-fold (without VM)');
        console.log('  --hide-vm-source         Encrypt the VM dispatch loop (requires loadstring/load)');
        console.log('  --no-hmac                Disable the HMAC-SHA256 payload integrity check');
        console.log('');
        console.log('Control-flow flattening flags (VM mode only):');
        console.log('  --cff-full               Full state-machine CFF with dispatch table (default)');
        console.log('  --cff-legacy             Legacy block reorder + junk padding');
        console.log('  --no-cff                 Disable bytecode-level CFF');
        console.log('');
        console.log('Dialect / Target flags (default: --luau):');
        console.log('  --luau                   Target Luau');
        console.log('  --roblox                 Target Roblox runtime');
        console.log('  --luajit                 Target LuaJIT');
        console.log('  --lua51                  Target Lua 5.1');
        console.log('  --lua52                  Target Lua 5.2');
        console.log('  --lua53                  Target Lua 5.3');
        console.log('  --lua54                  Target Lua 5.4');
        console.log('  --lua55                  Target Lua 5.5');
        console.log('  --fivem                  Target FiveM/RedM (CfxLua, Lua 5.4 based)');
        console.log("  --gmod                   Target Garry's Mod (GLua, LuaJIT 2.0.4 based)");
        console.log('  --target <name>          Specify target name directly');
        console.log('');
        console.log('Anti-Tamper flags:');
        console.log('  --full-anti-tamper       All checks enabled (default)');
        console.log('  --minimal-anti-tamper    Relaxed checks for sandboxes/hooked environments');
        console.log('  --no-anti-tamper         Disable anti-tamper');
        console.log('  --at-v1                  Use legacy Anti-Tamper v1 (Roblox physics/timing)');
        console.log('  --at-v2                  Use Anti-Tamper v2');
        console.log('  --at-v3                  Use Anti-Tamper v3 (hardened Roblox state-machine, default)');
        process.exit(1);
    }

    if (forceVm && forceFold) {
        console.log('[!] You cannot use --vm and --fold simultaneously.');
        process.exit(1);
    }

    if ((atNone ? 1 : 0) + (atMinimal ? 1 : 0) + (atFull ? 1 : 0) > 1) {
        console.log('[!] You can only pick one of: --full-anti-tamper, --minimal-anti-tamper, --no-anti-tamper');
        process.exit(1);
    }

    if ((cffFull ? 1 : 0) + (cffLegacy ? 1 : 0) + (cffNone ? 1 : 0) > 1) {
        console.log('[!] You can only pick one of: --cff-full, --cff-legacy, --no-cff');
        process.exit(1);
    }

    let cffMode;
    if (cffLegacy) {
        cffMode = 'legacy';
    } else if (cffNone) {
        cffMode = 'none';
    } else {
        cffMode = 'full';
    }

    if (hideVmSource) {
        console.log('[!] WARNING: --hide-vm-source loads the VM dispatch loop via loadstring/load.');
        console.log('[!] This is a WEAK protection method. Any executor, debugger or hook that');
        console.log('[!] intercepts loadstring/load can recover the plain VM source.');
        let answer = 'n';
        const rl = readline.createInterface({ input, output });
        try {
            answer = (await rl.question('[?] Continue with this weak protection method? (Y/N): ')).trim().toLowerCase();
        } catch {
            answer = 'n';
        } finally {
            rl.close();
        }
        if (answer !== 'y') {
            console.log('[!] Aborted.');
            process.exit(0);
        }
    }

    let antiTamperLevel;
    if (atNone) {
        antiTamperLevel = 'none';
    } else if (atMinimal) {
        antiTamperLevel = 'minimal';
    } else {
        antiTamperLevel = 'full';
    }

    const inputPath = posArgs[0];
    let outputPath;
    if (posArgs.length > 1) {
        outputPath = posArgs[1];
    } else {
        const base = inputPath.replace(/\.lua$/, '');
        outputPath = `${base}_obf.lua`;
    }

    let source = fs.readFileSync(inputPath, 'utf8');
    if (source.charCodeAt(0) === 0xFEFF) {
        source = source.slice(1);
    }

    const obf = new Obfuscator(source);
    let result;
    let mode;
    try {
        [result, mode] = obf.obfuscate({
            forceVm,
            forceFold,
            antiTamperLevel,
            hideVmSource,
            atVersion,
            atTarget,
            cffMode,
            noHmac,
        });
    } catch (e) {
        console.log(`[!] ${e.message}`);
        process.exit(1);
    }

    fs.writeFileSync(outputPath, result, 'utf8');

    console.log(`[+] Weak:    v${WEAK_VERSION}`);
    console.log(`[+] Input:   ${inputPath}`);
    console.log(`[+] Output:  ${outputPath}`);
    console.log(`[+] Target:  ${atTarget}`);
    console.log(`[+] Mode:    ${mode}`);
}

main();
