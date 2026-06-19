/**
 * WASI polyfill for running wasm32-wasi programs in the browser.
 *
 * Uses uwasi as the WASI implementation and BrowserFS as the filesystem backend.
 */
import { WASI, useAll } from 'uwasi';
import { initFilesystem, createPreopens } from './filesystem';
import { loadWasmModule, instantiateWasmModule } from './loader';
import type { WasiConfig, WasmRunResult } from './types';

export type { WasiConfig, WasmRunResult };

/**
 * Create a WASI instance configured for browser execution.
 *
 * @param config - Configuration options
 * @returns Configured WASI instance
 */
export async function createWasi(config: WasiConfig = {}): Promise<WASI> {
  const {
    args = ['program'],
    env = {},
    stdout,
    stderr,
    fsBackend = 'memory',
    storeName = 'wasi-fs',
  } = config;

  // Initialize the virtual filesystem
  const fs = await initFilesystem(fsBackend, storeName);
  const preopens = createPreopens(fs);

  // Create stdout/stderr capture buffers
  let stdoutChunks: Uint8Array[] = [];
  let stderrChunks: Uint8Array[] = [];

  const defaultStdout = (chunk: Uint8Array) => {
    stdoutChunks.push(new Uint8Array(chunk));
    console.log(new TextDecoder().decode(chunk));
  };

  const defaultStderr = (chunk: Uint8Array) => {
    stderrChunks.push(new Uint8Array(chunk));
    console.error(new TextDecoder().decode(chunk));
  };

  // Create the WASI instance with all features enabled
  const wasi = new WASI({
    version: 'preview1',
    args,
    env,
    stdout: stdout ?? defaultStdout,
    stderr: stderr ?? defaultStderr,
    preopens,
    features: [useAll()],
  });

  // Attach capture buffers to the instance for later retrieval
  (wasi as any).__stdoutChunks = stdoutChunks;
  (wasi as any).__stderrChunks = stderrChunks;

  return wasi;
}

/**
 * Run a WASM module with WASI support.
 *
 * @param source - URL string or ArrayBuffer containing the WASM binary
 * @param config - Configuration options
 * @returns Result including exit code and captured output
 */
export async function runWasm(
  source: string | ArrayBuffer,
  config: WasiConfig = {}
): Promise<WasmRunResult> {
  // Capture output
  let stdoutOutput = '';
  let stderrOutput = '';

  const stdoutCallback = (chunk: Uint8Array) => {
    const text = new TextDecoder().decode(chunk);
    stdoutOutput += text;
    console.log(text);
  };

  const stderrCallback = (chunk: Uint8Array) => {
    const text = new TextDecoder().decode(chunk);
    stderrOutput += text;
    console.error(text);
  };

  // Create WASI with capture callbacks
  const wasi = await createWasi({
    ...config,
    stdout: stdoutCallback,
    stderr: stderrCallback,
  });

  // Load and instantiate the WASM module
  const module = await loadWasmModule(source);
  const instance = await instantiateWasmModule(module, {
    wasi_snapshot_preview1: wasi.wasiImport,
  });

  // Run the program
  let exitCode = 0;
  try {
    wasi.start(instance);
  } catch (e: any) {
    // WASI proc_exit throws with the exit code
    if (e.code !== undefined) {
      exitCode = e.code;
    } else {
      throw e;
    }
  }

  return {
    exitCode,
    stdout: stdoutOutput.trim(),
    stderr: stderrOutput.trim(),
  };
}

/**
 * Get the WASI import object for manual instantiation.
 *
 * @param wasi - WASI instance created by createWasi()
 * @returns Import object for WebAssembly.instantiate
 */
export function getWasiImports(wasi: WASI): WebAssembly.Imports {
  return {
    wasi_snapshot_preview1: wasi.wasiImport,
  };
}

// Re-export sub-modules for advanced usage
export { initFilesystem, createPreopens } from './filesystem';
export { loadWasmModule, instantiateWasmModule, loadAndInstantiate } from './loader';

// Export ModuleLoader
export { ModuleLoader, createModuleLoader, createRequireFunction, loadModuleFromSource } from './module-loader';
export { ModuleResolver, createResolver } from './resolver';
export { createBuiltins, isBuiltinModule } from './builtins';
export * from './path-utils';
