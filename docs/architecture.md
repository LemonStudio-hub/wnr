# Architecture

This document describes the system architecture of wnr-core, its subsystems, data flow, and key design decisions.

## Overview

wnr-core is a browser-based runtime that emulates Node.js functionality. It is designed as a layered architecture with clear separation of concerns:

```
┌─────────────────────────────────────────────────────────┐
│                    Application Layer                     │
│              (Terminal, Demos, User Code)                │
├─────────────────────────────────────────────────────────┤
│                    Runtime Layer                         │
│   ┌──────────┐  ┌──────────────┐  ┌─────────────────┐  │
│   │ Terminal  │  │  Module      │  │   npm Package   │  │
│   │ Emulator  │  │  Loader      │  │   Manager       │  │
│   └────┬─────┘  └──────┬───────┘  └───────┬─────────┘  │
├────────┼────────────────┼──────────────────┼────────────┤
│        │     Polyfill Layer               │            │
│   ┌────┴────────────────┴──────────────────┴─────────┐  │
│   │           Node.js Built-in Module Polyfills       │  │
│   │    path│events│buffer│stream│crypto│http│net│...   │  │
│   └──────────────────────┬───────────────────────────┘  │
├──────────────────────────┼──────────────────────────────┤
│                    Core Layer                            │
│   ┌──────────────────────┴───────────────────────────┐  │
│   │              Virtual Filesystem (BrowserFS)       │  │
│   ├──────────────────────────────────────────────────┤  │
│   │         WASI Polyfill (uwasi + BrowserFS)         │  │
│   ├──────────────────────────────────────────────────┤  │
│   │       Service Worker Bridge (MessageChannel)      │  │
│   └──────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘
```

## Subsystems

### 1. WASI Polyfill (`wasi-polyfill/`)

The foundational layer that provides browser-based WASI Preview 1 support.

**Key components:**

| File | Purpose |
|------|---------|
| `index.ts` | Main entry point — `createWasi()`, `runWasm()`, `getWasiImports()` |
| `types.ts` | Core type definitions (`WasiConfig`, `WasmRunResult`, `Module`, etc.) |
| `wasi-impl.ts` | Custom WASI wrapper with environment variable handling |
| `filesystem.ts` | BrowserFS initialization (InMemory / IndexedDB backends) |
| `loader.ts` | WASM module loading and instantiation |
| `path-utils.ts` | Path manipulation utilities (join, resolve, dirname, etc.) |

**Data flow:**

```
User Code
    │
    ▼
createWasi(config)
    │
    ├── initFilesystem(backend) ──► BrowserFS (InMemory | IndexedDB)
    │
    ├── createPreopens(fs) ──► { '/': fs }
    │
    └── new WASI({ preopens, features: [useAll()] })
            │
            ▼
    runWasm(source, config)
            │
            ├── loadWasmModule(source) ──► WebAssembly.compile()
            │
            ├── instantiateWasmModule(module, imports)
            │
            └── wasi.start(instance)
                    │
                    ├── stdout callback ──► captured output
                    ├── stderr callback ──► captured output
                    └── proc_exit ──► exit code
```

### 2. CommonJS Module System

A full Node.js-compatible `require()` implementation.

**Key components:**

| File | Purpose |
|------|---------|
| `module-loader.ts` | `ModuleLoader` class — main require() implementation |
| `resolver.ts` | `ModuleResolver` — Node.js module resolution algorithm |
| `compiler.ts` | Module wrapping, compilation, and execution |

**Resolution algorithm:**

```
require(request)
    │
    ├── Is it a built-in module? ──► Return from builtins registry
    │
    ├── Is it a relative path ('./foo', '../bar')?
    │   └── resolve(dirname(currentModule), request)
    │
    ├── Is it an absolute path ('/foo/bar')?
    │   └── resolve(request)
    │
    └── Is it a package name ('lodash', '@scope/pkg')?
        └── Search node_modules directories upward:
            /current/dir/node_modules/<pkg>
            /current/node_modules/<pkg>
            /node_modules/<pkg>
                │
                ├── Read package.json → main field
                ├── Try index.js, index.json
                └── Handle scoped packages (@scope/pkg)
```

**Module wrapping:**

Every `.js` file is wrapped in the Node.js module wrapper:

```javascript
(function(exports, require, module, __filename, __dirname) {
  // Original file contents
});
```

**Circular dependency handling:**

When a circular dependency is detected (module A requires module B which requires module A), the loader returns the partially-populated `exports` object. This matches Node.js behavior:

```
A loading → B loading → A detected as circular
    → Return A's partial exports to B
    → B finishes loading
→ A finishes loading with B's exports
```

### 3. Built-in Module Polyfills (`wasi-polyfill/builtins/`)

Browser-compatible implementations of 12 Node.js core modules.

**Architecture pattern:**

Each built-in module follows the factory pattern:

```typescript
// Each module exports a factory function
export function createXxxModule(): any {
  return {
    // Module API
  };
}

// Some modules also export classes for direct use
export class MyStream extends EventEmitter {
  // ...
}
```

**Dependency graph:**

```
events (base — no dependencies)
  │
  ├── stream (depends on events)
  │     │
  │     ├── http (depends on stream, net, events)
  │     └── net (depends on stream, events)
  │
  ├── buffer (standalone)
  ├── crypto (wraps Web Crypto API)
  ├── path (standalone)
  ├── url (wraps browser URL API)
  ├── querystring (standalone)
  ├── assert (standalone)
  ├── util (standalone)
  └── os (standalone)
```

### 4. npm Package Manager (`wasi-polyfill/npm/`)

An in-browser npm client that fetches packages from the real npm registry.

**Key components:**

| File | Purpose |
|------|---------|
| `registry.ts` | `NpmRegistry` — HTTP client for registry.npmjs.org |
| `resolver.ts` | `DependencyResolver` — semver-based dependency resolution |
| `installer.ts` | `PackageInstaller` — download, extract, install packages |
| `tar.ts` | Tar archive parser + gzip decompression (pako) |

**Installation flow:**

```
npmInstall('lodash', options)
    │
    ▼
NpmRegistry.getPackage('lodash')
    │
    ├── fetch('https://registry.npmjs.org/lodash')
    └── Parse package metadata
            │
            ▼
    DependencyResolver.resolve('lodash', versionRange)
            │
            ├── Find matching version via semver
            ├── Resolve all dependencies recursively
            └── Deduplicate (prefer highest compatible version)
                    │
                    ▼
            PackageInstaller.install(resolvedPackages)
                    │
                    ├── Download tarball: fetch(dist.tarball)
                    ├── Decompress gzip: pako.ungzip()
                    ├── Parse tar: extract file entries
                    └── Write to virtual filesystem:
                        /node_modules/<pkg>/...
```

### 5. Service Worker Bridge

Enables in-browser HTTP servers by intercepting fetch requests via a Service Worker.

**Architecture:**

```
Browser Tab (Main Thread)          Service Worker
┌─────────────────────┐           ┌──────────────────┐
│                     │           │                  │
│  HTTP Server        │           │  Fetch           │
│  (http.createServer)│           │  Interception    │
│         │           │           │       │          │
│         ▼           │           │       ▼          │
│  ServerRegistry     │           │  virtual-server  │
│         │           │           │  -sw.js          │
│         ▼           │           │       │          │
│  ServiceWorkerBridge│◄─────────►│       │          │
│  (MessageChannel)   │           │       │          │
│         │           │           │       │          │
│         ▼           │           │       ▼          │
│  Request Handler    │           │  Response        │
│  (req, res) => {}   │           │  (via Channel)   │
│                     │           │                  │
└─────────────────────┘           └──────────────────┘
```

**Request flow:**

1. Browser makes a fetch request to `/__vtp_server__/...`
2. Service Worker intercepts the request
3. SW creates a MessageChannel and sends the request to the main thread
4. `ServiceWorkerBridge` receives the request and looks up the registered server
5. The server's request handler processes the request
6. The response is sent back through the MessageChannel
7. SW returns the response to the original fetch

### 6. Terminal Emulator (`terminal/`)

A Linux-style shell with xterm.js integration.

**Key components:**

| File | Purpose |
|------|---------|
| `terminal.ts` | `TerminalApp` — xterm.js integration, keyboard handling |
| `shell.ts` | `Shell` — command parsing, execution, history, aliases |
| `types.ts` | Type definitions |
| `commands/` | Command implementations by category |

**Command execution flow:**

```
User input: "ls -la | grep .ts > output.txt"
    │
    ▼
Shell.parse(input)
    │
    ├── Tokenize: ["ls", "-la", "|", "grep", ".ts", ">", "output.txt"]
    ├── Parse redirects: [{ type: 'stdout', target: 'output.txt' }]
    ├── Parse pipes: ls → grep
    └── Expand globs (if any)
            │
            ▼
    Shell.execute(parsed)
            │
            ├── Execute: ls -la (with ctx.fs, ctx.cwd)
            │   └── CommandResult { code: 0, stdout: "..." }
            │
            ├── Pipe: pass stdout to grep
            │
            ├── Execute: grep .ts (stdin = ls output)
            │   └── CommandResult { code: 0, stdout: "..." }
            │
            └── Redirect: write stdout to output.txt
```

## Key Design Decisions

### 1. BrowserFS as the Virtual Filesystem

**Decision:** Use BrowserFS with InMemory and IndexedDB backends.

**Rationale:**
- Provides a Node.js-compatible `fs` API, enabling existing Node.js code patterns
- InMemory backend for ephemeral sessions (fast, no persistence)
- IndexedDB backend for persistent storage (survives page reloads)
- Allows WASI programs to access a real filesystem interface

### 2. Factory Pattern for Built-in Modules

**Decision:** Each built-in module uses a factory function (`createXxxModule()`).

**Rationale:**
- Clean separation — each module is self-contained
- Easy to test — instantiate modules independently
- Easy to extend — add new modules without modifying existing code
- Matches Node.js module semantics (each `require()` returns a fresh reference if needed)

### 3. Service Worker for HTTP Server

**Decision:** Use Service Worker fetch interception for in-browser HTTP servers.

**Rationale:**
- The only way to intercept HTTP requests in the browser
- Enables real HTTP server behavior (Express-like routing)
- Works with the same origin — no CORS issues
- Uses MessageChannel for efficient async communication

### 4. pako for Tar/Gzip Extraction

**Decision:** Use pako for gzip decompression and a custom tar parser.

**Rationale:**
- pako is a well-tested, pure-JavaScript gzip implementation
- npm tarballs are gzip-compressed tar archives
- No native dependencies required — works in any browser
- Custom tar parser gives full control over extraction

### 5. semver for Version Resolution

**Decision:** Use the `semver` npm package for version matching.

**Rationale:**
- Industry-standard semantic versioning implementation
- Handles complex ranges (`^1.0.0`, `~1.2.3`, `>=1.0.0 <2.0.0`)
- Same logic npm uses — ensures compatibility
- Well-tested with edge cases

## Security Considerations

### Virtual Filesystem Isolation

All file operations occur within the BrowserFS virtual filesystem. Modules cannot access the host filesystem or other browser storage (unless explicitly using IndexedDB backend).

### Service Worker Scope

The Service Worker only intercepts requests to `/__vtp_server__` paths. Regular page requests and external API calls are unaffected.

### npm Package Execution

Packages installed from npm are executed in the browser's JavaScript runtime, subject to the same security policies (same-origin policy, CSP, etc.) as any other browser JavaScript.

### WASI Sandbox

WASI programs run in a WebAssembly sandbox with only the capabilities explicitly provided through the WASI imports. They can only access the virtual filesystem preopened directories.

## Performance Considerations

### Module Caching

The `ModuleLoader` caches loaded modules by resolved filename. Subsequent `require()` calls for the same module return the cached exports immediately.

### Lazy Loading

Built-in modules are only instantiated when first required. The `createBuiltins()` function creates all modules, but individual factory functions can be called on demand.

### Virtual Filesystem Overhead

BrowserFS InMemory backend is fast (in-memory operations). IndexedDB backend has higher latency due to async storage operations, but provides persistence.

### Tar Extraction

Tar extraction is CPU-bound (gzip decompression + tar parsing). Large packages may cause brief UI freezes. Consider using a Web Worker for heavy extraction operations.
