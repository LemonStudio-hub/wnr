/**
 * WASM module loading and instantiation helpers.
 */

/**
 * Load a WASM module from a URL or ArrayBuffer.
 *
 * @param source - URL string or ArrayBuffer containing the WASM binary
 * @returns Compiled WebAssembly module
 */
export async function loadWasmModule(
  source: string | ArrayBuffer
): Promise<WebAssembly.Module> {
  let bytes: ArrayBuffer;

  if (typeof source === 'string') {
    const response = await fetch(source);
    if (!response.ok) {
      throw new Error(`Failed to fetch WASM module: ${response.status} ${response.statusText}`);
    }
    bytes = await response.arrayBuffer();
  } else {
    bytes = source;
  }

  return WebAssembly.compile(bytes);
}

/**
 * Instantiate a compiled WASM module with the given imports.
 *
 * @param module - Compiled WebAssembly module
 * @param imports - Import object (including WASI imports)
 * @returns WebAssembly instance
 */
export async function instantiateWasmModule(
  module: WebAssembly.Module,
  imports: WebAssembly.Imports
): Promise<WebAssembly.Instance> {
  const { instance } = await WebAssembly.instantiate(module, imports);
  return instance;
}

/**
 * Load and instantiate a WASM module in one step.
 *
 * @param source - URL string or ArrayBuffer containing the WASM binary
 * @param imports - Import object (including WASI imports)
 * @returns WebAssembly instance
 */
export async function loadAndInstantiate(
  source: string | ArrayBuffer,
  imports: WebAssembly.Imports
): Promise<WebAssembly.Instance> {
  const module = await loadWasmModule(source);
  return instantiateWasmModule(module, imports);
}
