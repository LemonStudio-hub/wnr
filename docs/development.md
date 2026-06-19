# Development Guide

This guide covers building, testing, debugging, and extending wnr-core.

## Prerequisites

- **Node.js** 18 or later
- **npm** 9 or later
- **Rust toolchain** (for WASI demos):
  ```bash
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
  rustup target add wasm32-wasip1
  ```
- **Git**

## Project Structure

```
wnr-core/
├── wasi-polyfill/          # Core polyfill library (TypeScript)
│   ├── builtins/           # Node.js built-in module polyfills
│   └── npm/                # Browser-side npm package manager
├── terminal/               # Terminal emulator (TypeScript + Svelte)
│   └── commands/           # Shell command implementations
├── wasi-hello/             # Rust WASI demo project
├── test-*.mjs              # Test files
├── docs/                   # Documentation
└── *.html, *.mjs           # Demo files
```

## Setting Up the Development Environment

### 1. Clone and Install

```bash
git clone https://github.com/LemonStudio-hub/wnr-core.git
cd wnr-core
cd .. && npm install
```

### 2. Build the WASI Demo

```bash
cd wnr-core
node build-wasi-demo.js
```

This compiles the Rust hello-world program to `wasi_hello.wasm`.

### 3. Verify Setup

```bash
node run-wasi-demo.mjs
```

Expected output:

```
Hello from WASI!
Exit code: 0
```

## Running Tests

wnr-core uses a custom test framework with assertion helpers. Tests are run directly with Node.js.

### Core Module Tests

Tests the 6 core module polyfills: Buffer, Stream, Crypto, Assert, URL, Querystring.

```bash
node test-core-modules.mjs
```

**What it tests:**
- Buffer creation, reading, writing, encoding
- Stream readable/writable/duplex behavior
- Crypto hash, HMAC, random bytes
- Assert equality, deep equality, throws
- URL parsing and formatting
- Querystring parse and stringify

### Net/HTTP Module Tests

Tests net.Socket, net.Server, http.IncomingMessage, http.ServerResponse, http.ClientRequest, http.Server.

```bash
node test-net-http-modules.mjs
```

**What it tests:**
- Socket creation, connection, read/write
- Server creation and request handling
- HTTP request/response objects
- STATUS_CODES mapping
- Express-like route handling
- Service Worker bridge simulation

### npm Package Manager Tests

Tests the npm registry client, dependency resolver, tar extraction, and package installer.

```bash
node test-npm-package-manager.mjs
```

**What it tests:**
- Registry client (mock HTTP)
- Semver matching and range resolution
- Dependency resolution with deduplication
- Tar archive creation and parsing
- Tarball extraction
- Package installation to virtual filesystem

### Running All Tests

```bash
node test-core-modules.mjs && \
node test-net-http-modules.mjs && \
node test-npm-package-manager.mjs
```

## Writing Tests

### Test Structure

Tests use a custom assertion framework. Each test file follows this pattern:

```javascript
// test-example.mjs

// ============================================================================
// Assertion Helpers
// ============================================================================

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`  ✅ ${message}`);
  } else {
    failed++;
    console.error(`  ❌ ${message}`);
  }
}

function assertEqual(actual, expected, message) {
  const pass = actual === expected;
  if (!pass) {
    console.error(`    Expected: ${expected}`);
    console.error(`    Actual:   ${actual}`);
  }
  assert(pass, message);
}

function assertDeepEqual(actual, expected, message) {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  if (!pass) {
    console.error(`    Expected: ${JSON.stringify(expected)}`);
    console.error(`    Actual:   ${JSON.stringify(actual)}`);
  }
  assert(pass, message);
}

// ============================================================================
// Test Suite
// ============================================================================

console.log('\n📦 Test Suite Name');
console.log('='.repeat(50));

console.log('\n--- Category ---');
{
  // Test cases
  assertEqual(1 + 1, 2, 'Addition works');
  assert(true, 'Truth is true');
}

// ============================================================================
// Summary
// ============================================================================

console.log('\n' + '='.repeat(50));
console.log(`Results: ${passed} passed, ${failed} failed`);

if (failed > 0) {
  process.exit(1);
}
```

### Adding New Tests

1. Create a new test file: `test-my-feature.mjs`
2. Import the modules you want to test
3. Write test cases using the assertion helpers
4. Run with `node test-my-feature.mjs`

## Building

### Building the WASI Demo

```bash
node build-wasi-demo.js
```

This runs:

```bash
cd wasi-hello && cargo build --target wasm32-wasip1 --release
```

The output is `wasi-hello/target/wasm32-wasip1/release/wasi_hello.wasm`.

### Building the Worker

The `worker.js` file is a compiled TypeScript Web Worker. If you modify the source, rebuild with:

```bash
# From the parent SvelteKit project
npm run build
```

## Debugging

### Browser DevTools

1. Open the browser's Developer Tools (F12)
2. **Console tab**: View `console.log` output from WASI programs and module loader
3. **Sources tab**: Set breakpoints in TypeScript source files (if source maps are available)
4. **Network tab**: Monitor npm registry API calls and tarball downloads
5. **Application tab**: Inspect IndexedDB storage (when using `indexeddb` backend)

### Debug Logging

Enable debug logging in the ModuleLoader:

```typescript
const loader = createModuleLoader({
  fs,
  basePath: '/app',
  debug: true, // Enable debug logging
});
```

### Common Issues

**Module not found:**

```
Error: Cannot find module './my-module'
```

- Check that the file exists in the virtual filesystem
- Verify the path is correct (relative to the requiring module)
- Use `fs.readFileSync` to verify the file content

**Circular dependency issues:**

```
TypeError: Cannot read property 'xxx' of undefined
```

- This usually indicates a circular dependency
- The module returns partial exports when circular dependencies are detected
- Restructure your modules to avoid circular imports

**WASI program crashes:**

- Check `result.stderr` for error messages
- Ensure the WASM binary was compiled for `wasm32-wasip1`
- Verify required files exist in the virtual filesystem

## Extending wnr-core

### Adding a New Built-in Module

1. Create `wasi-polyfill/builtins/my-module.ts`:

```typescript
/**
 * MyModule - browser polyfill for Node.js 'mymodule'.
 */

export function createMyModule(): any {
  return {
    myFunction(arg: string): string {
      return arg.toUpperCase();
    },

    myConstant: 42,
  };
}

// Optionally export classes
export class MyClass {
  constructor(public value: number) {}

  getValue(): number {
    return this.value;
  }
}
```

2. Register in `wasi-polyfill/builtins/index.ts`:

```typescript
import { createMyModule } from './my-module';

// Add to createBuiltins()
export function createBuiltins(): Record<string, any> {
  return {
    // ... existing modules
    mymodule: createMyModule(),
  };
}

// Add to builtinModuleNames
export const builtinModuleNames = [
  // ... existing names
  'mymodule',
];

// Export the factory
export { createMyModule } from './my-module';
export { MyClass } from './my-module';
```

3. Add tests in `test-core-modules.mjs` (or create a new test file)

4. Update `docs/built-in-modules.md`

### Adding a New Shell Command

1. Choose the appropriate category in `terminal/commands/`:

| Category | File | Commands |
|----------|------|----------|
| Core | `core.ts` | cd, pwd, echo, help, clear, export, alias, history |
| Filesystem | `filesystem.ts` | ls, cat, mkdir, rm, cp, mv, touch, chmod, find, tree |
| Text | `text.ts` | grep, head, tail, wc, sort, uniq, cut, tr, sed, awk |
| System | `system.ts` | uname, date, uptime, env, whoami, which, ps, kill |
| Network | `network.ts` | curl, wget, ping, ifconfig |
| Package | `package.ts` | npm install, npm search, npm info, npm list |

2. Implement the command:

```typescript
// In terminal/commands/filesystem.ts

import type { CommandDefinition } from '../types';

export const myCommand: CommandDefinition = {
  name: 'mycommand',
  description: 'Short description of what it does',
  usage: 'mycommand [options] <args>',
  aliases: ['mc'], // Optional aliases

  execute(args, ctx, stdin) {
    // args: string[] — command arguments
    // ctx: TerminalContext — filesystem, cwd, env, etc.
    // stdin: string | undefined — piped input

    const { fs, cwd } = ctx;

    // Your implementation here
    const output = `Executed mycommand with args: ${args.join(' ')}`;

    return {
      code: 0,        // 0 = success, non-zero = error
      stdout: output,  // Standard output
      // stderr: '',   // Standard error (optional)
    };
  },
};
```

3. Register in the category's command array:

```typescript
// In terminal/commands/filesystem.ts
export const filesystemCommands = [
  // ... existing commands
  myCommand,
];
```

4. The command is automatically available since `shell.ts` imports all command categories.

### Adding a New npm Registry Feature

1. Extend `wasi-polyfill/npm/registry.ts`:

```typescript
// In NpmRegistry class
async getPackageDownloads(name: string): Promise<number> {
  const response = await fetch(`${this.downloadsUrl}/point/last-week/${name}`);
  if (!response.ok) {
    throw new Error(`Failed to get downloads: ${response.status}`);
  }
  const data = await response.json();
  return data.downloads;
}
```

2. Export from `wasi-polyfill/npm/index.ts`

3. Add tests in `test-npm-package-manager.mjs`

## Code Style Guidelines

### TypeScript

- Use strict TypeScript with explicit types
- Prefer `interface` over `type` for object shapes
- Use `const` for immutable values
- Use `readonly` for readonly properties

### Naming

- Files: `kebab-case.ts`
- Classes: `PascalCase`
- Functions: `camelCase`
- Constants: `UPPER_SNAKE_CASE`
- Interfaces: `PascalCase` (no `I` prefix)

### Documentation

- JSDoc for all public APIs
- `@param` and `@returns` for functions
- `@example` for complex APIs
- Inline comments for non-obvious logic

### Error Handling

- Use descriptive error messages
- Include context in error messages
- Use typed errors where appropriate
- Always handle async errors

## CI/CD

The project uses GitHub Actions for CI (in the parent repository). The pipeline:

1. **Lint**: TypeScript type checking
2. **Test**: Run all test suites
3. **Build**: Compile WASI demos and verify builds

### Running CI Locally

```bash
# Type checking
npx tsc --noEmit

# Tests
node test-core-modules.mjs
node test-net-http-modules.mjs
node test-npm-package-manager.mjs

# Build
node build-wasi-demo.js
```

## Release Process

1. Update `CHANGELOG.md` with the new version
2. Create a git tag: `git tag v0.2.0`
3. Push the tag: `git push origin v0.2.0`
4. GitHub Actions creates a release automatically
