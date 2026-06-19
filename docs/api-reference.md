# API Reference

Complete API documentation for wnr-core's public exports.

## Table of Contents

- [WASI Polyfill](#wasi-polyfill)
- [Module Loader](#module-loader)
- [Module Resolver](#module-resolver)
- [Built-in Modules](#built-in-modules)
- [npm Package Manager](#npm-package-manager)
- [Service Worker Bridge](#service-worker-bridge)
- [Terminal](#terminal)
- [Types](#types)

---

## WASI Polyfill

**Import:** `import { createWasi, runWasm, getWasiImports } from './wasi-polyfill'`

### `createWasi(config?)`

Create a WASI instance configured for browser execution.

**Parameters:**

| Name | Type | Default | Description |
|------|------|---------|-------------|
| `config` | `WasiConfig` | `{}` | Configuration options |

**Returns:** `Promise<WASI>`

**Example:**

```typescript
import { createWasi } from './wasi-polyfill';

const wasi = await createWasi({
  args: ['program', '--verbose'],
  env: { DEBUG: 'true' },
  fsBackend: 'memory',
});
```

---

### `runWasm(source, config?)`

Run a WASM module with WASI support. This is a convenience function that creates a WASI instance, loads the WASM module, and runs it.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `source` | `string \| ArrayBuffer` | URL string or ArrayBuffer containing the WASM binary |
| `config` | `WasiConfig` | Configuration options (same as `createWasi`) |

**Returns:** `Promise<WasmRunResult>`

**WasmRunResult:**

| Field | Type | Description |
|-------|------|-------------|
| `exitCode` | `number` | Exit code from the program (0 = success) |
| `stdout` | `string` | Captured stdout output |
| `stderr` | `string` | Captured stderr output |

**Example:**

```typescript
import { runWasm } from './wasi-polyfill';

const result = await runWasm('/path/to/program.wasm', {
  args: ['program', '--flag'],
  env: { HOME: '/' },
});

console.log('Exit code:', result.exitCode);
console.log('Output:', result.stdout);
```

---

### `getWasiImports(wasi)`

Get the WASI import object for manual WebAssembly instantiation.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `wasi` | `WASI` | WASI instance created by `createWasi()` |

**Returns:** `WebAssembly.Imports`

**Example:**

```typescript
import { createWasi, getWasiImports } from './wasi-polyfill';

const wasi = await createWasi();
const imports = getWasiImports(wasi);

// Use with WebAssembly.instantiate
const module = await WebAssembly.compile(wasmBytes);
const instance = await WebAssembly.instantiate(module, imports);
```

---

### `WasiConfig`

Configuration options for WASI instances.

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `args` | `string[]` | `['program']` | Command-line arguments |
| `env` | `Record<string, string>` | `{}` | Environment variables |
| `stdout` | `(chunk: Uint8Array) => void` | `console.log` | stdout callback |
| `stderr` | `(chunk: Uint8Array) => void` | `console.error` | stderr callback |
| `fsBackend` | `'memory' \| 'indexeddb'` | `'memory'` | Filesystem backend |
| `storeName` | `string` | `'wasi-fs'` | IndexedDB store name |

---

## Filesystem

### `initFilesystem(backend?, storeName?)`

Initialize the virtual filesystem.

**Parameters:**

| Name | Type | Default | Description |
|------|------|---------|-------------|
| `backend` | `'memory' \| 'indexeddb'` | `'memory'` | Storage backend |
| `storeName` | `string` | `'wasi-fs'` | IndexedDB store name |

**Returns:** `Promise<typeof import('fs')>` — A Node.js-compatible `fs` object

**Example:**

```typescript
import { initFilesystem } from './wasi-polyfill/filesystem';

// In-memory (ephemeral)
const fs = await initFilesystem('memory');

// IndexedDB (persistent)
const fs = await initFilesystem('indexeddb', 'my-app');
```

---

### `createPreopens(fs)`

Create preopened directory entries for WASI.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `fs` | `typeof import('fs')` | BrowserFS filesystem instance |

**Returns:** `Record<string, typeof import('fs')>` — Map of mount paths to filesystem instances

---

## Module Loader

**Import:** `import { ModuleLoader, createModuleLoader, createRequireFunction } from './wasi-polyfill'`

### `class ModuleLoader`

Main module loader class providing Node.js-style `require()`.

#### Constructor

```typescript
new ModuleLoader(config: ModuleLoaderConfig)
```

**ModuleLoaderConfig:**

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `builtins` | `Record<string, any>` | `{}` | Additional built-in modules |
| `globals` | `Record<string, any>` | `{}` | Global variables to inject |
| `basePath` | `string` | `'/'` | Base directory for resolution |
| `fs` | `typeof import('fs')` | *required* | Virtual filesystem |
| `debug` | `boolean` | `false` | Enable debug logging |

#### Methods

##### `require(request)`

Load a module by request (like Node.js `require()`).

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `request` | `string` | Module request (e.g., `'./foo'`, `'lodash'`, `'/bar'`) |

**Returns:** `any` — The module's exports

**Throws:** If the module cannot be found or has errors

---

##### `loadModule(filename)`

Load a module by resolved filename.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `filename` | `string` | The resolved filename to load |

**Returns:** `any` — The module's exports

---

##### `clearCache()`

Clear all cached modules.

---

##### `uncache(filename)`

Remove a specific module from cache.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `filename` | `string` | The filename to remove from cache |

---

##### `isCached(filename)`

Check if a module is cached.

**Returns:** `boolean`

---

##### `registerBuiltin(name, exports)`

Register a built-in module.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `name` | `string` | Module name |
| `exports` | `any` | Module exports |

---

##### `getBuiltinNames()`

Get list of registered built-in module names.

**Returns:** `string[]`

---

##### `isBuiltin(name)`

Check if a module name is a built-in.

**Returns:** `boolean`

---

##### `getCacheStats()`

Get cache statistics.

**Returns:** `{ size: number; modules: string[] }`

---

### `createModuleLoader(config)`

Factory function to create a `ModuleLoader` instance.

**Parameters:** Same as `ModuleLoader` constructor

**Returns:** `ModuleLoader`

---

### `createRequireFunction(fs, basePath?, builtins?)`

Create a standalone `require` function.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `fs` | `typeof import('fs')` | Virtual filesystem |
| `basePath` | `string` | Base directory |
| `builtins` | `Record<string, any>` | Built-in modules |

**Returns:** `RequireFunction`

---

## Module Resolver

**Import:** `import { ModuleResolver, createResolver } from './wasi-polyfill'`

### `class ModuleResolver`

Resolves module requests to filesystem paths.

#### Constructor

```typescript
new ModuleResolver(fs: typeof import('fs'), basePath: string)
```

#### Methods

##### `resolve(request, from?)`

Resolve a module request to an absolute path.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `request` | `string` | Module request |
| `from` | `string \| null` | The file making the request (for relative resolution) |

**Returns:** `string` — Absolute path

**Throws:** `Error` if module cannot be found

---

##### `clearCache()`

Clear the resolution cache.

---

### `createResolver(fs, basePath)`

Factory function to create a `ModuleResolver`.

**Returns:** `ModuleResolver`

---

## Built-in Modules

### `createBuiltins()`

Create a complete builtins registry with all 13 built-in modules.

**Returns:** `Record<string, any>` — Map of module names to module objects

**Example:**

```typescript
import { createBuiltins } from './wasi-polyfill';

const builtins = createBuiltins();
console.log(Object.keys(builtins));
// ['path', 'events', 'os', 'util', 'buffer', 'stream', 'crypto',
//  'assert', 'url', 'querystring', 'net', 'http', 'npm']
```

---

### `isBuiltinModule(name)`

Check if a module name is a built-in module.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `name` | `string` | Module name (supports `node:` prefix) |

**Returns:** `boolean`

---

### Individual Module Factories

Each built-in module has a factory function:

```typescript
import { createPathModule } from './wasi-polyfill/builtins/path';
import { createEventsModule } from './wasi-polyfill/builtins/events';
import { createBufferModule } from './wasi-polyfill/builtins/buffer';
import { createStreamModule } from './wasi-polyfill/builtins/stream';
import { createCryptoModule } from './wasi-polyfill/builtins/crypto';
import { createHttpModule } from './wasi-polyfill/builtins/http';
import { createNetModule } from './wasi-polyfill/builtins/net';
import { createUrlModule } from './wasi-polyfill/builtins/url';
import { createQuerystringModule } from './wasi-polyfill/builtins/querystring';
import { createAssertModule } from './wasi-polyfill/builtins/assert';
import { createUtilModule } from './wasi-polyfill/builtins/util';
import { createOsModule } from './wasi-polyfill/builtins/os';
```

See [Built-in Modules](built-in-modules.md) for detailed per-module documentation.

---

### Exported Classes

```typescript
import { EventEmitter } from './wasi-polyfill/builtins/events';
import { BrowserBuffer } from './wasi-polyfill/builtins/buffer';
import { Stream, Readable, Writable, Duplex, Transform, PassThrough } from './wasi-polyfill/builtins/stream';
import { Socket, NetServer } from './wasi-polyfill/builtins/net';
import { IncomingMessage, ServerResponse, ClientRequest, Agent, HttpServer } from './wasi-polyfill/builtins/http';
import { Url, URL, URLSearchParams } from './wasi-polyfill/builtins/url';
import { AssertionError } from './wasi-polyfill/builtins/assert';
```

---

## npm Package Manager

**Import:** `import { npmInstall, npmSearch, npmInfo, npmVersions } from './wasi-polyfill/npm'`

### `npmInstall(name, options?)`

Install a package to the virtual filesystem.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `name` | `string` | Package name (e.g., `'lodash'`, `'@scope/package'`) |
| `options` | `InstallOptions` | Installation options |

**InstallOptions:**

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `version` | `string` | `latest` | Version or semver range |
| `devDependencies` | `boolean` | `false` | Install dev dependencies |
| `peerDependencies` | `boolean` | `false` | Install peer dependencies |
| `optionalDependencies` | `boolean` | `true` | Install optional dependencies |
| `concurrency` | `number` | `4` | Max concurrent downloads |
| `basePath` | `string` | `'/'` | Installation base path |
| `fs` | `any` | — | Virtual filesystem |
| `registry` | `NpmRegistry` | — | Custom registry client |

**Returns:** `Promise<InstallResult>`

**InstallResult:**

| Field | Type | Description |
|-------|------|-------------|
| `installed` | `InstalledPackage[]` | Successfully installed packages |
| `errors` | `InstallError[]` | Installation errors |
| `duration` | `number` | Total time in milliseconds |

**Example:**

```typescript
import { npmInstall } from './wasi-polyfill/npm';

const result = await npmInstall('lodash', {
  fs,
  basePath: '/app',
  version: '^4.17.0',
});

console.log('Installed:', result.installed);
console.log('Errors:', result.errors);
console.log('Duration:', result.duration, 'ms');
```

---

### `npmInstallMultiple(packages, options?)`

Install multiple packages at once.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `packages` | `Array<string \| { name: string; version?: string }>` | Packages to install |
| `options` | `InstallOptions` | Installation options |

**Returns:** `Promise<InstallResult>`

---

### `npmSearch(query, options?)`

Search for packages in the npm registry.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `query` | `string` | Search query |
| `options.registry` | `NpmRegistry` | Custom registry client |
| `options.size` | `number` | Results per page (default: 20) |
| `options.from` | `number` | Offset for pagination |

**Returns:** `Promise<any>` — npm search results

---

### `npmInfo(name, options?)`

Get package information from the registry.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `name` | `string` | Package name |
| `options.registry` | `NpmRegistry` | Custom registry client |

**Returns:** `Promise<PackageMetadata>`

---

### `npmVersions(name, options?)`

Get available versions for a package.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `name` | `string` | Package name |
| `options.registry` | `NpmRegistry` | Custom registry client |

**Returns:** `Promise<string[]>`

---

### Classes

#### `NpmRegistry`

HTTP client for the npm registry.

```typescript
import { NpmRegistry } from './wasi-polyfill/npm';

const registry = new NpmRegistry({
  baseUrl: 'https://registry.npmjs.org',
  timeout: 30000,
});

const pkg = await registry.getPackage('lodash');
const versions = await registry.getVersions('lodash');
```

#### `DependencyResolver`

Semver-based dependency resolver.

```typescript
import { DependencyResolver } from './wasi-polyfill/npm';

const resolver = new DependencyResolver(registry);
const resolved = await resolver.resolve('lodash', '^4.17.0');
```

#### `PackageInstaller`

Package installer that downloads, extracts, and writes to virtual filesystem.

```typescript
import { PackageInstaller } from './wasi-polyfill/npm';

const installer = new PackageInstaller({
  fs,
  basePath: '/app',
  registry,
});

const result = await installer.install('lodash', { version: '^4.17.0' });
```

---

## Service Worker Bridge

**Import:** `import { ServiceWorkerBridge, ServerRegistry } from './wasi-polyfill/service-worker-bridge'`

### `ServiceWorkerBridge`

Manages communication between main thread and Service Worker.

#### Methods

##### `register()`

Register the Service Worker.

**Returns:** `Promise<void>`

---

##### `isActive()`

Check if the bridge is active.

**Returns:** `boolean`

---

##### `destroy()`

Clean up the bridge.

---

### `ServerRegistry`

Registry for in-browser HTTP servers.

#### Methods

##### `register(prefix, handler, server?)`

Register a server with a URL prefix.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `prefix` | `string` | URL prefix (e.g., `'/api'`) |
| `handler` | `(req, res) => void` | Request handler |
| `server` | `any` | Associated server instance |

---

##### `unregister(prefix)`

Unregister a server.

---

##### `get(prefix)`

Get a registered server entry.

---

##### `list()`

List all registered servers.

---

## Terminal

**Import:** `import { Shell } from './terminal/shell'`
**Import:** `import { TerminalApp } from './terminal/terminal'`

### `class Shell`

Shell engine with command parsing and execution.

#### Constructor

```typescript
new Shell(options: ShellOptions)
```

**ShellOptions:**

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `fs` | `any` | *required* | Virtual filesystem |
| `cwd` | `string` | `'/'` | Initial working directory |
| `env` | `Record<string, string>` | `{}` | Environment variables |
| `user` | `string` | `'user'` | Username |
| `hostname` | `string` | `'vtp-browser'` | Hostname |
| `cols` | `number` | `80` | Terminal columns |
| `rows` | `number` | `24` | Terminal rows |

#### Methods

##### `execute(input)`

Execute a command string.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `input` | `string` | Command string (e.g., `'ls -la \| grep .ts'`) |

**Returns:** `Promise<CommandResult>`

**CommandResult:**

| Field | Type | Description |
|-------|------|-------------|
| `code` | `number` | Exit code (0 = success) |
| `stdout` | `string` | Standard output |
| `stderr` | `string` | Standard error |

---

##### `parse(input)`

Parse a command string without executing it.

**Returns:** `ParsedCommand | null`

---

##### `complete(input)`

Get tab completions for partial input.

**Returns:** `string[]`

---

##### `registerCommand(cmd)`

Register a custom command.

**Parameters:**

| Name | Type | Description |
|------|------|-------------|
| `cmd` | `CommandDefinition` | Command definition |

**CommandDefinition:**

| Field | Type | Description |
|-------|------|-------------|
| `name` | `string` | Command name |
| `description` | `string` | Short description |
| `usage` | `string` | Usage string |
| `aliases` | `string[]` | Command aliases |
| `execute` | `(args, ctx, stdin?) => CommandResult` | Execution function |

---

### `class TerminalApp`

xterm.js integration for the terminal UI.

#### Constructor

```typescript
new TerminalApp(container: HTMLElement, options?: TerminalOptions)
```

#### Methods

##### `write(data)`

Write data to the terminal display.

---

##### `focus()`

Focus the terminal.

---

##### `destroy()`

Destroy the terminal instance.

---

## Types

All types are exported from their respective modules:

```typescript
// WASI types
export type { WasiConfig, WasmRunResult } from './wasi-polyfill';

// Module types
export type { Module, PackageJson, ModuleLoaderConfig, RequireFunction } from './wasi-polyfill/types';

// npm types
export type {
  PackageMetadata,
  VersionMetadata,
  ResolvedPackage,
  InstallResult,
  InstallOptions,
  InstalledPackage,
  InstallError,
  TarEntry,
  RegistryOptions,
} from './wasi-polyfill/npm';

// Terminal types
export type {
  TerminalContext,
  CommandResult,
  CommandDefinition,
  ParsedCommand,
  ShellOptions,
  Redirect,
} from './terminal/types';
```
