#!/usr/bin/env node

/**
 * Run the WASI demo in Node.js using uwasi with proper feature configuration.
 */
import { WASI, useAll } from 'uwasi';
import BrowserFS from 'browserfs';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');

console.log('🦀 WASI Demo - Running in Node.js\n');

// 1. Initialize BrowserFS
console.log('📦 Initializing BrowserFS (InMemory backend)...');
const bfs = await new Promise((resolve, reject) => {
  BrowserFS.configure({ fs: 'InMemory' }, (err) => {
    if (err) reject(new Error('BrowserFS init failed: ' + err.message));
    else resolve(BrowserFS.BFSRequire('fs'));
  });
});
console.log('✅ BrowserFS initialized\n');

// 2. Create /tmp directory
try { bfs.mkdirSync('/tmp', { recursive: true }); } catch {}

// 3. Load the WASM binary
console.log('📂 Loading wasi_hello.wasm...');
const wasmPath = join(rootDir, 'static/wasi_hello.wasm');
const wasmBytes = readFileSync(wasmPath);
console.log(`✅ Loaded ${wasmBytes.length} bytes\n`);

// 4. Create stdout/stderr capture
let stdoutOutput = '';
let stderrOutput = '';

// 5. Create WASI instance with environment variables
console.log('⚙️  Creating WASI instance...');

// Use the useAll feature to get all WASI functions including environ
const wasi = new WASI({
  version: 'preview1',
  args: ['wasi-hello', '--demo'],
  env: {
    HOME: '/home',
    WASI_TEST: 'browser-wasi-polyfill'
  },
  stdout: (chunk) => {
    const text = new TextDecoder().decode(chunk);
    stdoutOutput += text;
    process.stdout.write(text);
  },
  stderr: (chunk) => {
    const text = new TextDecoder().decode(chunk);
    stderrOutput += text;
    process.stderr.write(text);
  },
  preopens: { '/': bfs },
  features: [useAll()]
});
console.log('✅ WASI instance created\n');

// 6. Compile and instantiate
console.log('🔨 Compiling WASM module...');
const wasmModule = await WebAssembly.compile(wasmBytes);
console.log('✅ Module compiled');

console.log('🔗 Instantiating with WASI imports...');
const instance = await WebAssembly.instantiate(wasmModule, {
  wasi_snapshot_preview1: wasi.wasiImport
});
console.log('✅ Instance created\n');

// 7. Run the program
console.log('═══════════════════════════════════════');
console.log('  Running WASI Program');
console.log('═══════════════════════════════════════\n');

let exitCode = 0;
try {
  wasi.start(instance);
} catch (e) {
  if (e.code !== undefined) {
    exitCode = e.code;
  } else {
    throw e;
  }
}

console.log('\n═══════════════════════════════════════');
console.log(`  Program exited with code: ${exitCode}`);
console.log('═══════════════════════════════════════\n');

// 8. Verify filesystem operations
console.log('📁 Verifying filesystem operations...');
const testFile = '/tmp/wasi-test/hello.txt';
try {
  const contents = bfs.readFileSync(testFile, 'utf8');
  console.log(`✅ File "${testFile}" exists with contents: "${contents}"`);
} catch (e) {
  console.log(`⚠️  File "${testFile}" not found (filesystem may not persist across instances)`);
}

console.log('\n✨ WASI demo completed successfully!');
