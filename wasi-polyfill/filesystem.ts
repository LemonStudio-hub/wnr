/**
 * BrowserFS initialization and configuration helpers.
 */
import BrowserFS from 'browserfs';

/**
 * Initialize BrowserFS with the specified backend.
 *
 * @param backend - The filesystem backend to use
 * @param storeName - IndexedDB store name (only used with 'indexeddb')
 * @returns A Node.js-compatible `fs` object
 */
export async function initFilesystem(
  backend: 'memory' | 'indexeddb' = 'memory',
  storeName: string = 'wasi-fs'
): Promise<typeof import('fs')> {
  return new Promise((resolve, reject) => {
    const config = backend === 'indexeddb'
      ? { fs: 'IndexedDB' as const, options: { storeName } }
      : { fs: 'InMemory' as const };

    BrowserFS.configure(config, (err) => {
      if (err) {
        reject(new Error(`Failed to initialize BrowserFS: ${err.message}`));
        return;
      }

      const fs = BrowserFS.BFSRequire('fs');
      resolve(fs);
    });
  });
}

/**
 * Create preopened directory entries for WASI.
 *
 * @param fs - The BrowserFS filesystem instance
 * @returns A map of mount paths to filesystem instances
 */
export function createPreopens(
  fs: typeof import('fs')
): Record<string, typeof import('fs')> {
  // Ensure /tmp exists for WASI programs
  try {
    fs.mkdirSync('/tmp', { recursive: true });
  } catch {
    // Directory may already exist
  }

  return { '/': fs };
}
