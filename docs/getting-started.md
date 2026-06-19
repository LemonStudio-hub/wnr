# Getting Started

This guide walks you through setting up wnr-core and running your first programs in the browser.

## Prerequisites

- **Browser**: Chrome 89+, Firefox 89+, Safari 15+, or Edge 89+
- **Node.js**: 18 or later (for development)
- **Rust toolchain** (optional, for WASI demos):
  ```bash
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
  rustup target add wasm32-wasip1
  ```

## Installation

### Clone the Repository

```bash
git clone https://github.com/LemonStudio-hub/wnr-core.git
cd wnr-core
```

### Install Dependencies

wnr-core is part of a SvelteKit project. Install dependencies from the parent directory:

```bash
cd ..
npm install
```

## Your First WASI Program

### Step 1: Build the WASI Demo

The project includes a Rust hello-world program that compiles to WASM:

```bash
node build-wasi-demo.js
```

This compiles `wasi-hello/src/main.rs` to `wasi_hello.wasm` using `cargo build --target wasm32-wasip1 --release`.

### Step 2: Run in Node.js

```bash
node run-wasi-demo.mjs
```

Expected output:

```
Hello from WASI!
Exit code: 0
```

### Step 3: Run in the Browser

Open `wasi-demo.html` in your browser. The page loads `wasi_hello.wasm` and runs it using the WASI polyfill.

## Loading CommonJS Modules

### Step 1: Create a Virtual Filesystem

```typescript
import { initFilesystem } from './wasi-polyfill/filesystem';

// Create an in-memory filesystem
const fs = await initFilesystem('memory');
```

### Step 2: Write Modules to the Virtual FS

```typescript
// Create a simple module
fs.mkdirSync('/app', { recursive: true });
fs.writeFileSync('/app/greet.js', `
  module.exports = function(name) {
    return 'Hello, ' + name + '!';
  };
`);

fs.writeFileSync('/app/main.js', `
  const greet = require('./greet');
  console.log(greet('World'));
`);
```

### Step 3: Create a Module Loader

```typescript
import { createModuleLoader, createBuiltins } from './wasi-polyfill';

const loader = createModuleLoader({
  fs,
  basePath: '/app',
  builtins: createBuiltins(),
});
```

### Step 4: Load and Run Modules

```typescript
// Load the main module
const result = loader.require('./main');
// Output: "Hello, World!"
```

### Complete Example

```typescript
import { initFilesystem } from './wasi-polyfill/filesystem';
import { createModuleLoader, createBuiltins } from './wasi-polyfill';

async function main() {
  // 1. Initialize filesystem
  const fs = await initFilesystem('memory');

  // 2. Write modules
  fs.mkdirSync('/app', { recursive: true });
  fs.writeFileSync('/app/math.js', `
    exports.add = (a, b) => a + b;
    exports.multiply = (a, b) => a * b;
  `);

  fs.writeFileSync('/app/main.js', `
    const math = require('./math');
    console.log('2 + 3 =', math.add(2, 3));
    console.log('4 * 5 =', math.multiply(4, 5));
  `);

  // 3. Create loader
  const loader = createModuleLoader({
    fs,
    basePath: '/app',
    builtins: createBuiltins(),
  });

  // 4. Run
  loader.require('./main');
  // Output:
  // 2 + 3 = 5
  // 4 * 5 = 20
}

main().catch(console.error);
```

## Installing npm Packages

### Install a Single Package

```typescript
import { npmInstall } from './wasi-polyfill/npm';
import { initFilesystem } from './wasi-polyfill/filesystem';

const fs = await initFilesystem('memory');

// Install lodash from npm
const result = await npmInstall('lodash', {
  fs,
  basePath: '/app',
});

console.log('Installed:', result.installed.map(p => `${p.name}@${p.version}`));
console.log('Duration:', result.duration, 'ms');
```

### Use Installed Packages

```typescript
import { createModuleLoader, createBuiltins } from './wasi-polyfill';

// After installing lodash...
const loader = createModuleLoader({
  fs,
  basePath: '/app',
  builtins: createBuiltins(),
});

const _ = loader.require('lodash');
console.log(_.chunk([1, 2, 3, 4, 5, 6], 3));
// [[1, 2, 3], [4, 5, 6]]

console.log(_.uniq([1, 2, 2, 3, 3, 3]));
// [1, 2, 3]
```

### Install Multiple Packages

```typescript
import { npmInstallMultiple } from './wasi-polyfill/npm';

const result = await npmInstallMultiple(
  ['lodash', 'axios', { name: 'express', version: '^4.18.0' }],
  { fs, basePath: '/app' }
);

console.log('Installed packages:');
for (const pkg of result.installed) {
  console.log(`  ${pkg.name}@${pkg.version}`);
}
```

### Search for Packages

```typescript
import { npmSearch } from './wasi-polyfill/npm';

const results = await npmSearch('date utility', { size: 5 });
for (const item of results.objects) {
  console.log(`${item.package.name}: ${item.package.description}`);
}
```

## Using the Terminal

### Create a Shell

```typescript
import { Shell } from './terminal/shell';
import { initFilesystem } from './wasi-polyfill/filesystem';

const fs = await initFilesystem('memory');

// Create some files
fs.mkdirSync('/home/user', { recursive: true });
fs.writeFileSync('/home/user/hello.txt', 'Hello, World!');
fs.writeFileSync('/home/user/data.json', '{"key": "value"}');

// Create the shell
const shell = new Shell({
  fs,
  cwd: '/home/user',
  user: 'user',
  hostname: 'vtp',
});
```

### Execute Commands

```typescript
// List files
let result = await shell.execute('ls -la');
console.log(result.stdout);

// Read a file
result = await shell.execute('cat hello.txt');
console.log(result.stdout); // "Hello, World!"

// Use pipes
result = await shell.execute('ls -la | grep .txt');
console.log(result.stdout);

// Create directories
result = await shell.execute('mkdir -p projects/demo');

// Write to a file
result = await shell.execute('echo "new content" > projects/demo/readme.md');
```

### Tab Completion

```typescript
// Get completions for partial input
const completions = shell.complete('cat hel');
// Returns: ['hello.txt']
```

## Using Built-in Modules Directly

You can also use the built-in module polyfills directly without the module loader:

### Buffer

```typescript
import { BrowserBuffer } from './wasi-polyfill/builtins/buffer';

const buf = BrowserBuffer.from('Hello, World!');
console.log(buf.toString()); // "Hello, World!"
console.log(buf.length); // 13

const buf2 = BrowserBuffer.alloc(16);
buf2.writeUInt32BE(0xDEADBEEF, 0);
console.log(buf2.readUInt32BE(0)); // 3735928559
```

### Events

```typescript
import { EventEmitter } from './wasi-polyfill/builtins/events';

const emitter = new EventEmitter();

emitter.on('data', (value) => {
  console.log('Received:', value);
});

emitter.emit('data', 'Hello!'); // "Received: Hello!"
```

### Stream

```typescript
import { Readable, Writable } from './wasi-polyfill/builtins/stream';

const readable = new Readable({
  read() {
    this.push('Hello, ');
    this.push('World!');
    this.push(null); // End of stream
  }
});

const writable = new Writable({
  write(chunk, encoding, callback) {
    console.log('Written:', chunk.toString());
    callback();
  }
});

readable.pipe(writable);
```

### HTTP Server (via Service Worker Bridge)

```typescript
import { createHttpModule } from './wasi-polyfill/builtins/http';

const http = createHttpModule();

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ message: 'Hello from the browser!' }));
});

server.listen(3000, () => {
  console.log('Server running on port 3000');
});
```

## Using the WASI API

### Basic Usage

```typescript
import { runWasm } from './wasi-polyfill';

const result = await runWasm('/path/to/program.wasm', {
  args: ['program', '--verbose'],
  env: { DEBUG: 'true' },
});

if (result.exitCode === 0) {
  console.log('Success:', result.stdout);
} else {
  console.error('Failed:', result.stderr);
}
```

### Advanced Usage (Manual Instantiation)

```typescript
import { createWasi, getWasiImports, loadWasmModule, instantiateWasmModule } from './wasi-polyfill';

// Create WASI instance
const wasi = await createWasi({
  args: ['my-program'],
  env: { HOME: '/' },
  fsBackend: 'indexeddb', // Persistent storage
  storeName: 'my-app-fs',
});

// Load and instantiate WASM manually
const module = await loadWasmModule('/path/to/program.wasm');
const imports = getWasiImports(wasi);
const instance = await instantiateWasmModule(module, imports);

// Start the program
try {
  wasi.start(instance);
} catch (e) {
  if (e.code !== undefined) {
    console.log('Exit code:', e.code);
  }
}
```

### Custom stdout/stderr Handling

```typescript
import { createWasi } from './wasi-polyfill';

const wasi = await createWasi({
  stdout: (chunk) => {
    // Custom stdout handling (e.g., write to terminal)
    const text = new TextDecoder().decode(chunk);
    terminal.write(text);
  },
  stderr: (chunk) => {
    // Custom stderr handling (e.g., highlight in red)
    const text = new TextDecoder().decode(chunk);
    terminal.write(`\x1b[31m${text}\x1b[0m`);
  },
});
```

## Next Steps

- Read the [Architecture Guide](architecture.md) to understand how the system works
- Explore the [API Reference](api-reference.md) for complete API documentation
- Check the [Built-in Modules](built-in-modules.md) for Node.js compatibility details
- See the [Development Guide](development.md) to contribute to the project
