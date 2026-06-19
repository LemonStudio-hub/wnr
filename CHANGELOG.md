# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Open-source documentation (README, CONTRIBUTING, CHANGELOG)
- AGPL-3.0 license
- Comprehensive docs/ directory with architecture, API reference, getting started guide, built-in modules reference, and development guide

## [0.1.0] - 2024-01-01

### Added

#### WASI Polyfill
- Browser-based WASI Preview 1 runtime using `uwasi`
- Virtual filesystem with `BrowserFS` (InMemory and IndexedDB backends)
- WASM module loading and instantiation
- `createWasi()` — create configured WASI instances
- `runWasm()` — run WASM programs with captured stdout/stderr
- `getWasiImports()` — get WASI import objects for manual instantiation

#### CommonJS Module System
- Full `require()` implementation (`ModuleLoader`)
- Node.js-compatible module resolution algorithm (`ModuleResolver`)
- Module wrapping, compilation, and execution (`compiler.ts`)
- Module caching with circular dependency handling
- `node_modules` traversal and `package.json` main field resolution
- Scoped package support

#### Node.js Built-in Module Polyfills
- `path` — full path manipulation utilities
- `events` — EventEmitter class with on/once/emit/removeListener
- `buffer` — BrowserBuffer extending Uint8Array with read/write methods for all numeric types
- `stream` — Readable, Writable, Duplex, Transform, PassThrough with pipe/pipeline/finished
- `crypto` — Web Crypto API wrapper (randomBytes, createHash, createHmac, pbkdf2, scrypt, generateKeyPair, sign, verify, createCipheriv)
- `http` — HTTP client (fetch-based) and server (Service Worker bridge) with IncomingMessage, ServerResponse, ClientRequest, Agent, Server
- `net` — Socket (Duplex stream, WebSocket for external, virtual pipe for localhost) and Server
- `url` — URL parsing and formatting (wraps browser URL API)
- `querystring` — Query string parsing and formatting
- `assert` — Assertion utilities with AssertionError
- `util` — format, inspect, promisify, callbackify, and other utilities
- `os` — Browser environment stubs (hostname, platform, arch, etc.)

#### In-browser npm Package Manager
- `NpmRegistry` — fetch package metadata from npmjs.org
- `DependencyResolver` — semver-based dependency resolution with deduplication
- `PackageInstaller` — download, extract, and install packages to virtual filesystem
- Tar/gzip extraction using `pako`
- Convenience functions: `npmInstall`, `npmInstallMultiple`, `npmSearch`, `npmInfo`, `npmVersions`

#### Service Worker Bridge
- `ServiceWorkerBridge` — bidirectional communication between main thread and Service Worker
- `ServerRegistry` — register and manage in-browser HTTP servers
- Virtual HTTP server via Service Worker fetch interception at `/__vtp_server__`
- MessageChannel-based async request/response routing

#### Terminal Emulator
- xterm.js integration with keyboard handling (Ctrl+C, Ctrl+L, arrow keys)
- Shell engine with command parsing (tokenization, quoting, escaping)
- Pipes (`|`) and redirects (`>`, `>>`)
- Tab completion and command history
- Glob expansion and custom aliases
- Built-in commands across 6 categories:
  - Core: cd, pwd, echo, help, clear, export, alias, history
  - Filesystem: ls, cat, mkdir, rm, cp, mv, touch, chmod, find, tree
  - Text: grep, head, tail, wc, sort, uniq, cut, tr, sed, awk
  - System: uname, date, uptime, env, whoami, which, ps, kill
  - Network: curl, wget, ping, ifconfig
  - Package: npm install, npm search, npm info, npm list

#### Web Worker (VDF Computation)
- VDF (Verifiable Delay Function) computation in a Web Worker
- WASM module loading and execution
- Batch processing with progress reporting
- Heartbeat, pause/resume, and winner detection

#### Demos and Tests
- WASI hello-world demo (Rust → WASM)
- CommonJS module loading demo
- Browser-based WASI demo page
- Test suites for core modules, net/http modules, and npm package manager
