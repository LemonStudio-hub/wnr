/**
 * Custom WASI implementation with proper environment variable handling.
 *
 * This implementation wraps uwasi and adds proper environ_get/environ_sizes_get support.
 */
import { WASI as Uwasi } from 'uwasi';

interface WasiOptions {
  args?: string[];
  env?: Record<string, string>;
  stdout?: (chunk: Uint8Array) => void;
  stderr?: (chunk: Uint8Array) => void;
  preopens?: Record<string, any>;
}

/**
 * Create a WASI instance with proper environment variable handling.
 */
export function createWasiWithEnv(options: WasiOptions = {}): any {
  const {
    args = [],
    env = {},
    stdout,
    stderr,
    preopens = {},
  } = options;

  // Create the base uwasi instance
  const wasi = new Uwasi({
    version: 'preview1',
    args,
    env,
    stdout,
    stderr,
    preopens,
  });

  // Get the original import object
  const originalImports = wasi.wasiImport;

  // Create a wrapper that adds proper environ handling
  const enhancedImports: Record<string, any> = {};

  // Copy all original imports
  for (const [key, value] of Object.entries(originalImports)) {
    enhancedImports[key] = value;
  }

  // Override environ_sizes_get to return proper values
  enhancedImports.environ_sizes_get = (memory: WebAssembly.Memory, environCountPtr: number, environBufSizePtr: number) => {
    const view = new DataView(memory.buffer);

    // Calculate total size needed for environment strings
    let totalSize = 0;
    const entries = Object.entries(env);
    for (const [key, value] of entries) {
      // Format: "KEY=VALUE\0"
      totalSize += key.length + 1 + value.length + 1;
    }

    // Write count and buffer size
    view.setUint32(environCountPtr, entries.length, true);
    view.setUint32(environBufSizePtr, totalSize, true);

    return 0; // SUCCESS
  };

  // Override environ_get to write environment variables to memory
  enhancedImports.environ_get = (memory: WebAssembly.Memory, environPtrs: number, environBuf: number) => {
    const view = new DataView(memory.buffer);
    const encoder = new TextEncoder();

    let currentBufPos = environBuf;
    const entries = Object.entries(env);

    for (let i = 0; i < entries.length; i++) {
      const [key, value] = entries[i];
      const entry = `${key}=${value}\0`;
      const encoded = encoder.encode(entry);

      // Write pointer to this entry
      view.setUint32(environPtrs + i * 4, currentBufPos, true);

      // Write the entry string
      const uint8Array = new Uint8Array(memory.buffer, currentBufPos, encoded.length);
      uint8Array.set(encoded);

      currentBufPos += encoded.length;
    }

    // Write null terminator for the pointers array
    view.setUint32(environPtrs + entries.length * 4, 0, true);

    return 0; // SUCCESS
  };

  return {
    wasiImport: enhancedImports,
    start: (instance: WebAssembly.Instance) => {
      wasi.start(instance);
    },
    initialize: (instance: WebAssembly.Instance) => {
      wasi.initialize(instance);
    }
  };
}
