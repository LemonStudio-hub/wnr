#!/usr/bin/env node

/**
 * Build script for the WASI demo.
 *
 * This script:
 * 1. Builds the wasi-hello Rust binary for wasm32-wasip1
 * 2. Copies the .wasm file to the static directory
 */

import { execSync } from 'child_process';
import { existsSync, mkdirSync, copyFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');

// Paths
const wasmSource = join(rootDir, 'target/wasm32-wasip1/release/wasi_hello.wasm');
const wasmDest = join(rootDir, 'static/wasi_hello.wasm');

console.log('🦀 Building WASI demo...\n');

// Step 1: Build the Rust binary
console.log('📦 Building wasi-hello for wasm32-wasip1...');
try {
  execSync('cargo build --target wasm32-wasip1 --release -p wasi-hello', {
    cwd: rootDir,
    stdio: 'inherit'
  });
} catch (error) {
  console.error('❌ Failed to build wasi-hello:', error.message);
  process.exit(1);
}

// Step 2: Copy WASM to static directory
console.log('\n📋 Copying WASM to static directory...');
if (!existsSync(wasmSource)) {
  console.error(`❌ WASM file not found at: ${wasmSource}`);
  process.exit(1);
}

copyFileSync(wasmSource, wasmDest);
console.log(`✅ Copied to ${wasmDest}`);

// Summary
const size = existsSync(wasmDest) ? (await import('fs')).statSync(wasmDest).size : 0;
console.log(`\n✨ WASI demo build complete!`);
console.log(`   WASM size: ${(size / 1024).toFixed(1)} KB`);
console.log(`\n   To run the demo:`);
console.log(`   1. Start the dev server: npm run dev`);
console.log(`   2. Open: http://localhost:5173/wasi-demo.html`);
