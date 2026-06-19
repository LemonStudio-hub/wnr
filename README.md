# wnr-core

> **A browser-based runtime that brings Node.js to the web.** Run CommonJS modules, WASM/WASI programs, and HTTP servers entirely in the browser — no server-side Node.js required.

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6.svg)](https://www.typescriptlang.org/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

---

## Overview

**wnr-core** (internally codenamed **VTP** — Virtual Terminal Platform) is a comprehensive browser-side runtime environment that emulates core Node.js functionality. It enables developers to run Node.js-style applications, install real npm packages, execute WASM/WASI binaries, and even operate HTTP servers — all within a web page, with zero server-side infrastructure.

### Why wnr-core?

- **Zero backend required** — run Node.js code directly in the browser
- **Real npm packages** — install packages from the npm registry into a virtual filesystem
- **WASM/WASI support** — execute compiled Rust/C/C++ programs via WASI Preview 1
- **Full terminal experience** — a Linux-style shell with pipes, redirects, and tab completion
- **In-browser HTTP server** — intercept and handle HTTP requests via Service Workers

## Features

### 🧩 CommonJS Module System

A complete `require()` implementation that resolves modules from a virtual in-browser filesystem, supporting `node_modules` traversal, `package.json` resolution, scoped packages, and circular dependency handling.

### 📦 12 Node.js Built-in Module Polyfills

| Module | Status | Description |
|--------|--------|-------------|
| `path` | ✅ Full | Path manipulation utilities |
| `events` | ✅ Full | EventEmitter class |
| `buffer` | ✅ Full | Buffer extending Uint8Array |
| `stream` | ✅ Full | Readable, Writable, Duplex, Transform, PassThrough |
| `crypto` | ✅ Full | Wraps Web Crypto API |
| `http` | ✅ Full | Client (fetch) + Server (Service Worker bridge) |
| `net` | ✅ Full | Socket (WebSocket) + Server |
| `url` | ✅ Full | URL parsing (wraps browser URL API) |
| `querystring` | ✅ Full | Query string parsing and formatting |
| `assert` | ✅ Full | Assertion utilities |
| `util` | ✅ Full | format, inspect, promisify, etc. |
| `os` | ⚠️ Partial | Browser environment stubs |

### 📥 In-browser npm Package Manager

Fetch packages from the real npm registry, resolve dependencies with semver, download and extract tarballs, and install them into the virtual filesystem — all from the browser.

### 🖥️ Terminal Emulator

A full Linux-style shell powered by xterm.js, supporting:

- Built-in commands: `ls`, `cd`, `cat`, `echo`, `grep`, `mkdir`, `rm`, `cp`, `mv`, and more
- Pipes (`|`) and redirects (`>`, `>>`)
- Tab completion and command history
- Glob expansion (`*.js`, `src/**/*.ts`)
- Custom aliases

### 🔧 WASI Polyfill

Run `wasm32-wasip1` compiled programs (Rust, C, C++) in the browser using `uwasi` and `BrowserFS` as the virtual filesystem backend.

### 🌐 In-browser HTTP Server

A virtual HTTP server that works via Service Worker fetch interception. Requests to `/__vtp_server__` are intercepted by the Service Worker, forwarded to the main thread via MessageChannel, and handled by in-browser server implementations.

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                      Browser Tab                         │
│                                                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │   Terminal    │  │  Module      │  │   npm        │  │
│  │   (xterm.js) │  │  Loader      │  │   Manager    │  │
│  │              │  │  (require()) │  │              │  │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  │
│         │                 │                  │          │
│  ┌──────┴─────────────────┴──────────────────┴───────┐  │
│  │              Built-in Module Polyfills             │  │
│  │  path│events│buffer│stream│crypto│http│net│url│... │  │
│  └──────────────────────┬────────────────────────────┘  │
│                         │                                │
│  ┌──────────────────────┴────────────────────────────┐  │
│  │              Virtual Filesystem (BrowserFS)        │  │
│  │           InMemory / IndexedDB Backends            │  │
│  └──────────────────────┬────────────────────────────┘  │
│                         │                                │
│  ┌──────────────────────┴────────────────────────────┐  │
│  │         WASI Polyfill (uwasi + BrowserFS)          │  │
│  │         Service Worker Bridge (MessageChannel)     │  │
│  └───────────────────────────────────────────────────┘  │
│                                                          │
└─────────────────────────────────────────────────────────┘
         ▲                                    ▲
         │ npm registry (fetch)               │ SW interception
         ▼                                    ▼
   ┌───────────┐                    ┌───────────────────┐
   │ npmjs.org │                    │  Service Worker   │
   └───────────┘                    │  (virtual-server) │
                                    └───────────────────┘
```

## Quick Start

### Prerequisites

- A modern browser (Chrome 89+, Firefox 89+, Safari 15+, Edge 89+)
- Node.js 18+ (for development and building)
- Rust toolchain with `wasm32-wasip1` target (for WASI demos)

### Installation

```bash
# Clone the repository
git clone https://github.com/LemonStudio-hub/wnr-core.git
cd wnr-core

# Install dependencies (from parent SvelteKit project)
npm install
```

### Running a WASI Program

```typescript
import { runWasm } from './wasi-polyfill';

// Run a WASM binary in the browser
const result = await runWasm('/path/to/program.wasm', {
  args: ['program', '--flag', 'value'],
  env: { HOME: '/' },
});

console.log('Exit code:', result.exitCode);
console.log('stdout:', result.stdout);
console.log('stderr:', result.stderr);
```

### Loading CommonJS Modules

```typescript
import { createModuleLoader, createBuiltins } from './wasi-polyfill';
import { initFilesystem } from './wasi-polyfill/filesystem';

// Initialize the virtual filesystem
const fs = await initFilesystem('memory');

// Write a module to the virtual FS
fs.writeFileSync('/app/greet.js', `
  module.exports = function(name) {
    return 'Hello, ' + name + '!';
  };
`);

// Create a module loader
const loader = createModuleLoader({
  fs,
  basePath: '/app',
  builtins: createBuiltins(),
});

// Load the module
const greet = loader.require('./greet');
console.log(greet('World')); // "Hello, World!"
```

### Installing npm Packages

```typescript
import { npmInstall } from './wasi-polyfill/npm';
import { initFilesystem } from './wasi-polyfill/filesystem';

const fs = await initFilesystem('memory');

// Install lodash from the npm registry
const result = await npmInstall('lodash', {
  fs,
  basePath: '/app',
});

console.log('Installed:', result.installed.map(p => p.name));

// Now you can require it
const _ = loader.require('lodash');
console.log(_.chunk([1, 2, 3, 4], 2)); // [[1, 2], [3, 4]]
```

### Using the Terminal

```typescript
import { Shell } from './terminal/shell';
import { TerminalApp } from './terminal/terminal';

// Create a shell with virtual filesystem
const shell = new Shell({
  fs: virtualFs,
  cwd: '/home/user',
  user: 'user',
  hostname: 'vtp',
});

// Execute a command
const result = await shell.execute('ls -la /app');
console.log(result.stdout);
```

## Project Structure

```
wnr-core/
├── wasi-polyfill/              # Core polyfill library
│   ├── index.ts                # Main entry point (createWasi, runWasm)
│   ├── types.ts                # Core type definitions
│   ├── wasi-impl.ts            # WASI wrapper with environ handling
│   ├── filesystem.ts           # BrowserFS initialization
│   ├── loader.ts               # WASM module loading
│   ├── module-loader.ts        # CommonJS require() implementation
│   ├── resolver.ts             # Module resolution algorithm
│   ├── compiler.ts             # Module wrapping and compilation
│   ├── path-utils.ts           # Path manipulation utilities
│   ├── service-worker-bridge.ts# SW ↔ main thread bridge
│   ├── builtins/               # Node.js built-in module polyfills
│   │   ├── index.ts            # Registry of all builtins
│   │   ├── buffer.ts           # Buffer (extends Uint8Array)
│   │   ├── stream.ts           # Readable, Writable, Duplex, Transform
│   │   ├── http.ts             # HTTP client + server
│   │   ├── net.ts              # Socket + Server
│   │   ├── crypto.ts           # Web Crypto API wrapper
│   │   ├── events.ts           # EventEmitter
│   │   ├── path.ts             # Path utilities
│   │   ├── url.ts              # URL parsing
│   │   ├── querystring.ts      # Query string utilities
│   │   ├── assert.ts           # Assertion utilities
│   │   ├── util.ts             # format, inspect, promisify
│   │   └── os.ts               # OS info stubs
│   └── npm/                    # Browser-side npm package manager
│       ├── index.ts            # Main entry + convenience functions
│       ├── types.ts            # Type definitions
│       ├── registry.ts         # npm registry API client
│       ├── resolver.ts         # Dependency resolver (semver)
│       ├── installer.ts        # Package installer
│       └── tar.ts              # Tar/gzip extraction (pako)
│
├── terminal/                   # Terminal emulator subsystem
│   ├── index.ts                # Barrel export
│   ├── terminal.ts             # xterm.js integration
│   ├── shell.ts                # Shell engine (parsing, execution)
│   ├── types.ts                # Type definitions
│   ├── +page.svelte            # SvelteKit page
│   └── commands/               # Shell commands
│       ├── index.ts            # Barrel export
│       ├── core.ts             # cd, pwd, echo, help
│       ├── filesystem.ts       # ls, cat, mkdir, rm, cp, mv
│       ├── text.ts             # grep, head, tail, wc, sort
│       ├── system.ts           # uname, date, uptime, env
│       ├── network.ts          # curl, wget, ping
│       └── package.ts          # npm install
│
├── wasi-hello/                 # Rust WASI demo project
│   ├── Cargo.toml
│   └── src/main.rs
│
├── Terminal.svelte             # Terminal Svelte component
├── virtual-server-sw.js        # Service Worker for virtual HTTP server
├── worker.js                   # Web Worker for VDF computation
├── build-wasi-demo.js          # Build script for WASI demo
├── wasi-demo.html              # Browser-based WASI demo page
├── run-module-demo.mjs         # CommonJS module loading demo
├── run-wasi-demo.mjs           # WASI execution demo
│
├── test-core-modules.mjs       # Tests: core module polyfills
├── test-net-http-modules.mjs   # Tests: net/http modules
├── test-npm-package-manager.mjs# Tests: npm package manager
│
├── LICENSE                     # AGPL-3.0
├── README.md                   # This file
├── CONTRIBUTING.md             # Contribution guidelines
├── CHANGELOG.md                # Version history
└── docs/                       # Detailed documentation
    ├── architecture.md         # System architecture
    ├── api-reference.md        # Full API documentation
    ├── getting-started.md      # Getting started guide
    ├── built-in-modules.md     # Built-in modules reference
    └── development.md          # Development guide
```

## Documentation

| Document | Description |
|----------|-------------|
| [Architecture](docs/architecture.md) | System design, subsystem descriptions, data flow |
| [API Reference](docs/api-reference.md) | Complete API documentation for all exports |
| [Getting Started](docs/getting-started.md) | Installation, setup, and first steps |
| [Built-in Modules](docs/built-in-modules.md) | Compatibility matrix and per-module details |
| [Development](docs/development.md) | Build, test, debug, and extend |

## Development

```bash
# Run tests
node test-core-modules.mjs
node test-net-http-modules.mjs
node test-npm-package-manager.mjs

# Build WASI demo
node build-wasi-demo.js

# Run WASI demo in Node.js
node run-wasi-demo.mjs
```

See [Development Guide](docs/development.md) for detailed instructions.

## Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## License

This project is licensed under the **GNU Affero General Public License v3.0** — see the [LICENSE](LICENSE) file for details.

```
Copyright (C) 2024 LemonStudio-hub

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as published
by the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.
```

## Acknowledgments

- [uwasi](https://github.com/nicolo-ribaudo/uwasi) — WASI implementation for JavaScript
- [BrowserFS](https://github.com/nicolo-ribaudo/browserfs) — In-browser filesystem
- [xterm.js](https://github.com/nicolo-ribaudo/xterm.js) — Terminal emulator frontend
- [pako](https://github.com/nicolo-ribaudo/pako) — Gzip compression in JavaScript
- [semver](https://github.com/npm/node-semver) — Semantic versioning
