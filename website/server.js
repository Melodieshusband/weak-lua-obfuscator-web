import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Obfuscator } from '../obfuscator.js';
import { WEAK_VERSION } from '../codegen.js';

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.dirname(__filename);
const PROJECT_ROOT = path.dirname(ROOT);
const STATIC = path.join(ROOT, 'static');

const MAX_SOURCE_BYTES = 512 * 1024;
const MAX_REQUEST_BYTES = 2 * 1024 * 1024;

const TARGETS = {
    luau: 'Luau',
    roblox: 'Roblox Luau',
    luajit: 'LuaJIT 2.0 / 2.1',
    lua51: 'Lua 5.1',
    lua52: 'Lua 5.2',
    lua53: 'Lua 5.3',
    lua54: 'Lua 5.4',
    lua55: 'Lua 5.5',
    fivem: 'FiveM / RedM',
    glua: "Garry's Mod (GLua)",
};

const MODES = ['vm', 'fold'];
const CFF_MODES = ['full', 'legacy', 'none'];
const ANTI_TAMPER_LEVELS = ['full', 'minimal', 'none'];

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.woff2': 'font/woff2',
    '.ico': 'image/x-icon',
    '.txt': 'text/plain; charset=utf-8',
};

function sendJson(res, status, payload) {
    const body = Buffer.from(JSON.stringify(payload), 'utf8');
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': String(body.length),
        'Cache-Control': 'no-store',
    });
    res.end(body);
}

function readBody(req, maxBytes) {
    return new Promise((resolve, reject) => {
        const contentLengthHeader = req.headers['content-length'];
        if (contentLengthHeader !== undefined) {
            const parsedLength = Number.parseInt(String(contentLengthHeader), 10);
            if (!Number.isFinite(parsedLength) || parsedLength < 0) {
                reject(Object.assign(new Error('Invalid Content-Length'), { status: 400 }));
                return;
            }
            if (parsedLength === 0) {
                reject(Object.assign(new Error('Empty request body'), { status: 400 }));
                return;
            }
            if (parsedLength > maxBytes) {
                reject(Object.assign(new Error('Request body is too large'), { status: 413 }));
                return;
            }
        }

        const chunks = [];
        let total = 0;
        let finished = false;

        req.on('data', (chunk) => {
            if (finished) return;
            total += chunk.length;
            if (total > maxBytes) {
                finished = true;
                reject(Object.assign(new Error('Request body is too large'), { status: 413 }));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });

        req.on('end', () => {
            if (finished) return;
            finished = true;
            if (total === 0) {
                reject(Object.assign(new Error('Empty request body'), { status: 400 }));
                return;
            }
            resolve(Buffer.concat(chunks));
        });

        req.on('error', (err) => {
            if (finished) return;
            finished = true;
            reject(Object.assign(new Error(err.message || 'Request read error'), { status: 400 }));
        });
    });
}

function serveStatic(req, res, pathname) {
    let relPath = decodeURIComponent(pathname);
    if (relPath === '/' || relPath === '') {
        relPath = '/index.html';
    }
    const resolved = path.resolve(STATIC, `.${relPath}`);
    const staticRoot = path.resolve(STATIC);
    if (resolved !== staticRoot && !resolved.startsWith(staticRoot + path.sep)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
    }

    fs.stat(resolved, (statErr, stats) => {
        if (!statErr && stats.isFile()) {
            const ext = path.extname(resolved).toLowerCase();
            const contentType = MIME_TYPES[ext] || 'application/octet-stream';
            fs.readFile(resolved, (readErr, data) => {
                if (readErr) {
                    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
                    res.end('Internal server error');
                    return;
                }
                res.writeHead(200, {
                    'Content-Type': contentType,
                    'Content-Length': String(data.length),
                });
                res.end(data);
            });
            return;
        }
        const projResolved = path.resolve(PROJECT_ROOT, `.${relPath}`);
        const projRoot = path.resolve(PROJECT_ROOT);
        if (
            (projResolved.startsWith(projRoot + path.sep)) &&
            path.dirname(projResolved) === projRoot &&
            path.extname(projResolved).toLowerCase() === '.js'
        ) {
            fs.readFile(projResolved, (readErr, data) => {
                if (readErr) {
                    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                    res.end('Not found');
                    return;
                }
                res.writeHead(200, {
                    'Content-Type': MIME_TYPES['.js'],
                    'Content-Length': String(data.length),
                });
                res.end(data);
            });
            return;
        }
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
    });
}

async function handleObfuscate(req, res) {
    let rawBody;
    try {
        rawBody = await readBody(req, MAX_REQUEST_BYTES);
    } catch (err) {
        sendJson(res, err.status || 400, { ok: false, error: err.message });
        return;
    }

    let payload;
    try {
        payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
        sendJson(res, 400, { ok: false, error: 'Malformed JSON body' });
        return;
    }

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        sendJson(res, 400, { ok: false, error: 'Expected a JSON object' });
        return;
    }

    const source = payload.source ?? '';
    if (typeof source !== 'string' || !source.trim()) {
        sendJson(res, 400, { ok: false, error: 'Source code is empty' });
        return;
    }
    if (Buffer.byteLength(source, 'utf8') > MAX_SOURCE_BYTES) {
        sendJson(res, 413, { ok: false, error: 'Source exceeds the 512 KB limit' });
        return;
    }

    const target = payload.target ?? 'luau';
    if (!Object.prototype.hasOwnProperty.call(TARGETS, target)) {
        sendJson(res, 400, { ok: false, error: 'Unknown target' });
        return;
    }

    const mode = payload.mode ?? 'vm';
    if (!MODES.includes(mode)) {
        sendJson(res, 400, { ok: false, error: 'Unknown mode' });
        return;
    }

    const cff = payload.cff ?? 'full';
    if (!CFF_MODES.includes(cff)) {
        sendJson(res, 400, { ok: false, error: 'Unknown control-flow flattening mode' });
        return;
    }

    const antiTamper = payload.antiTamper ?? 'full';
    if (!ANTI_TAMPER_LEVELS.includes(antiTamper)) {
        sendJson(res, 400, { ok: false, error: 'Unknown anti-tamper level' });
        return;
    }

    const hideVmSource = Boolean(payload.hideVmSource);
    const noHmac = Boolean(payload.noHmac);
    const atVersion = typeof payload.atVersion === 'string' && ['v1', 'v2', 'v3'].includes(payload.atVersion)
        ? payload.atVersion
        : 'v3';

    const started = performance.now();
    let output;
    let modeLabel;
    try {
        const obfuscator = new Obfuscator(source);
        [output, modeLabel] = obfuscator.obfuscate({
            forceVm: mode === 'vm',
            forceFold: mode === 'fold',
            antiTamperLevel: antiTamper,
            hideVmSource,
            atVersion,
            atTarget: target,
            cffMode: cff,
            noHmac,
        });
    } catch (err) {
        const msg = (err && err.message) ? String(err.message) : 'Obfuscation failed';
        if (msg.trim() === '--vm Error') {
            sendJson(res, 400, {
                ok: false,
                error: 'This script could not be compiled to bytecode. Try Fold mode or check the syntax.',
            });
            return;
        }
        sendJson(res, 500, { ok: false, error: `Obfuscation failed: ${msg}` });
        return;
    }

    const elapsed = (performance.now() - started) / 1000;
    sendJson(res, 200, {
        ok: true,
        output,
        mode: modeLabel,
        target: TARGETS[target],
        version: WEAK_VERSION,
        bytes: Buffer.byteLength(output, 'utf8'),
        elapsed: Math.round(elapsed * 100) / 100,
    });
}

function parseArgs(argv) {
    let host = '127.0.0.1';
    let port = 8080;
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--host' && i + 1 < argv.length) {
            host = argv[++i];
        } else if (arg.startsWith('--host=')) {
            host = arg.slice('--host='.length);
        } else if (arg === '--port' && i + 1 < argv.length) {
            const p = Number.parseInt(argv[++i], 10);
            if (Number.isFinite(p) && p > 0 && p <= 65535) port = p;
        } else if (arg.startsWith('--port=')) {
            const p = Number.parseInt(arg.slice('--port='.length), 10);
            if (Number.isFinite(p) && p > 0 && p <= 65535) port = p;
        }
    }
    return { host, port };
}

function main() {
    const { host, port } = parseArgs(process.argv.slice(2));

    const server = http.createServer((req, res) => {
        const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
        const pathname = reqUrl.pathname;
        console.log(`[${new Date().toISOString()}] ${req.method} ${pathname}`);

        if (req.method === 'GET') {
            if (pathname === '/api/info') {
                sendJson(res, 200, {
                    version: WEAK_VERSION,
                    targets: TARGETS,
                    modes: MODES,
                    cff: CFF_MODES,
                    antiTamper: ANTI_TAMPER_LEVELS,
                    maxSourceBytes: MAX_SOURCE_BYTES,
                });
                return;
            }
            if (pathname === '/api/health') {
                sendJson(res, 200, { ok: true, version: WEAK_VERSION });
                return;
            }
            serveStatic(req, res, pathname);
            return;
        }

        if (req.method === 'POST') {
            if (pathname === '/api/obfuscate') {
                handleObfuscate(req, res);
                return;
            }
            sendJson(res, 404, { ok: false, error: 'Not found' });
            return;
        }

        sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    });

    server.listen(port, host, () => {
        console.log(`Weak Obfuscator v${WEAK_VERSION}`);
        console.log(`Serving on http://${host}:${port}`);
        console.log('Press Ctrl+C to stop.');
    });

    const shutdown = () => {
        console.log('\nStopped.');
        server.close(() => process.exit(0));
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}

main();
