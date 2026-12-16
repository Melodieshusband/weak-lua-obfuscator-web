# Weak Obfuscator Website

Local website and playground for the Weak Lua / Luau obfuscator (Node.js). It uses only the Node.js standard library and imports the obfuscator directly from the parent directory.

## Run

```bash
cd website
node server.js
```

Then open http://127.0.0.1:8080.

On Windows you can also double-click `start.bat`.

## Use it from a phone

Start the server on your local network:

```bash
node server.js --host 0.0.0.0 --port 8080
```

Find the computer's LAN address (`ipconfig` on Windows), then open `http://<lan-ip>:8080` on a phone connected to the same Wi-Fi. Only expose the server on networks you trust: any client that can reach it can run the local obfuscator.

## Playground

- Type, paste, drag and drop, or upload a `.lua`, `.luau` or `.txt` file.
- Syntax highlighting for Lua and Luau, auto-closing pairs for `()`, `[]`, `{}`, `""`, `''` and backticks, smart indentation on Enter, and Tab indentation.
- The draft is saved to localStorage, so a reload does not lose your script.
- Choose a target, mode, control-flow flattening level and anti-tamper level.
- Enabling Hide VM Source asks for explicit confirmation, because the build becomes weaker.
- Copy the result or download it as `<name>_obf.lua`.

Limits: 512 KB of source per request, 2 MB per request body.

## Structure

```
website/
├── server.js                 HTTP server and obfuscation API
├── start.bat                 Windows launcher
└── static/
    ├── index.html            Landing page and playground
    ├── styles.css            Site styles
    ├── app.js                Editor, upload, modal and playground logic
    ├── manifest.webmanifest  Mobile install metadata
    └── favicon.svg           Site icon
```

## API

`GET /api/info` returns the version and the supported targets, modes, flattening modes and anti-tamper levels.

`POST /api/obfuscate` accepts JSON:

```json
{
  "source": "print('hello')",
  "target": "luau",
  "mode": "vm",
  "cff": "full",
  "antiTamper": "full",
  "hideVmSource": false,
  "noHmac": false
}
```

The response contains `output`, `mode` (the full build description), `target`, `version`, `bytes` and `elapsed`.

## Notes

The playground mirrors the CLI flags. `hideVmSource` requires `loadstring` or `load` in the target runtime, and `--hide-vm-source` output is weaker than the default build.
