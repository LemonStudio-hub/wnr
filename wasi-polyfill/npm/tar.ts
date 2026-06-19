/**
 * Tar extraction utilities for the browser
 *
 * Provides gzip decompression (using pako) and tar archive parsing.
 * Extracts npm package tarballs to the virtual filesystem.
 */

import { ungzip } from 'pako';
import type { TarEntry } from './types';

// ============================================================================
// Constants
// ============================================================================

const BLOCK_SIZE = 512;
const HEADER_SIZE = 512;

// File types in tar header
const FILE_TYPES: Record<string, TarEntry['type']> = {
  '0': 'file',    // Regular file
  '': 'file',     // Also regular file
  '1': 'hardlink',
  '2': 'symlink',
  '5': 'directory',
};

// ============================================================================
// Public API
// ============================================================================

/**
 * Decompress gzip data using pako
 */
export function decompressGzip(data: ArrayBuffer): Uint8Array {
  return ungzip(new Uint8Array(data));
}

/**
 * Parse a tar archive (uncompressed) into entries
 */
export function parseTar(data: Uint8Array): TarEntry[] {
  const entries: TarEntry[] = [];
  let offset = 0;

  while (offset < data.length) {
    // Check for end-of-archive (two consecutive zero blocks)
    if (offset + BLOCK_SIZE * 2 <= data.length) {
      const isEnd = isZeroBlock(data, offset) && isZeroBlock(data, offset + BLOCK_SIZE);
      if (isEnd) break;
    }

    // Read header
    const header = readHeader(data, offset);
    if (!header) break;

    offset += HEADER_SIZE;

    // Handle file data
    if (header.type === 'file' && header.size > 0) {
      header.data = data.slice(offset, offset + header.size);
      offset += header.size;

      // Pad to 512-byte boundary
      const padding = (BLOCK_SIZE - (header.size % BLOCK_SIZE)) % BLOCK_SIZE;
      offset += padding;
    }

    entries.push(header);
  }

  return entries;
}

/**
 * Extract a tarball (gzip + tar) to the virtual filesystem
 *
 * npm tarballs have a "package/" prefix directory that we strip
 */
export function extractTarball(
  data: ArrayBuffer,
  destPath: string,
  fs: any,
  options?: { stripPrefix?: number }
): void {
  const stripPrefix = options?.stripPrefix ?? 1; // Strip "package/" by default

  // Decompress gzip
  const tarData = decompressGzip(data);

  // Parse tar
  const entries = parseTar(tarData);

  // Ensure destination directory exists
  fs.mkdirSync(destPath, { recursive: true });

  // Extract entries
  for (const entry of entries) {
    // Strip the leading directory (e.g., "package/")
    const pathParts = entry.name.split('/').filter((p: string) => p !== '');
    const strippedParts = pathParts.slice(stripPrefix);

    if (strippedParts.length === 0) continue;

    const targetPath = destPath + '/' + strippedParts.join('/');

    switch (entry.type) {
      case 'directory':
        fs.mkdirSync(targetPath, { recursive: true });
        break;

      case 'file':
        // Ensure parent directory exists
        const parentDir = targetPath.substring(0, targetPath.lastIndexOf('/'));
        if (parentDir) {
          fs.mkdirSync(parentDir, { recursive: true });
        }
        // Write file data
        if (entry.data) {
          const content = new TextDecoder().decode(entry.data);
          fs.writeFileSync(targetPath, content);
        }
        break;

      case 'symlink':
        // Ensure parent directory exists
        const symlinkParent = targetPath.substring(0, targetPath.lastIndexOf('/'));
        if (symlinkParent) {
          fs.mkdirSync(symlinkParent, { recursive: true });
        }
        // Create symlink if supported
        if (fs.symlinkSync && entry.linkname) {
          try {
            fs.symlinkSync(entry.linkname, targetPath);
          } catch (e) {
            // Symlink creation may not be supported in all backends
            // Copy the target file instead
            const targetContent = readFileContent(fs, entry.linkname, entry.name, destPath, stripPrefix);
            if (targetContent !== null) {
              fs.writeFileSync(targetPath, targetContent);
            }
          }
        }
        break;
    }
  }
}

/**
 * Extract a tarball and return the list of files created
 */
export function extractTarballToList(
  data: ArrayBuffer,
  destPath: string,
  fs: any,
  options?: { stripPrefix?: number }
): string[] {
  const stripPrefix = options?.stripPrefix ?? 1;
  const files: string[] = [];

  // Decompress gzip
  const tarData = decompressGzip(data);

  // Parse tar
  const entries = parseTar(tarData);

  // Ensure destination directory exists
  fs.mkdirSync(destPath, { recursive: true });

  // Extract entries
  for (const entry of entries) {
    const pathParts = entry.name.split('/').filter((p: string) => p !== '');
    const strippedParts = pathParts.slice(stripPrefix);

    if (strippedParts.length === 0) continue;

    const targetPath = destPath + '/' + strippedParts.join('/');

    switch (entry.type) {
      case 'directory':
        fs.mkdirSync(targetPath, { recursive: true });
        break;

      case 'file':
        const parentDir = targetPath.substring(0, targetPath.lastIndexOf('/'));
        if (parentDir) {
          fs.mkdirSync(parentDir, { recursive: true });
        }
        if (entry.data) {
          const content = new TextDecoder().decode(entry.data);
          fs.writeFileSync(targetPath, content);
          files.push(targetPath);
        }
        break;
    }
  }

  return files;
}

// ============================================================================
// Private Helpers
// ============================================================================

/**
 * Read a tar header block
 */
function readHeader(data: Uint8Array, offset: number): TarEntry | null {
  // Check if block is all zeros (end marker)
  if (isZeroBlock(data, offset)) {
    return null;
  }

  // Read header fields
  const name = readString(data, offset, 100);
  const mode = readOctal(data, offset + 100, 8);
  const uid = readOctal(data, offset + 108, 8);
  const gid = readOctal(data, offset + 116, 8);
  const size = readOctal(data, offset + 124, 12);
  const mtime = readOctal(data, offset + 136, 12);
  const typeflag = readString(data, offset + 156, 1);
  const linkname = readString(data, offset + 157, 100);

  // Handle ustar long names (prefix field)
  let fullName = name;
  const magic = readString(data, offset + 257, 6);
  if (magic === 'ustar') {
    const prefix = readString(data, offset + 345, 155);
    if (prefix) {
      fullName = prefix + '/' + name;
    }
  }

  // Determine file type
  const type = FILE_TYPES[typeflag] || 'file';

  return {
    name: fullName,
    type,
    mode,
    size,
    mtime: new Date(mtime * 1000),
    linkname: linkname || undefined,
    uid,
    gid,
  };
}

/**
 * Read a string from a Uint8Array
 */
function readString(data: Uint8Array, offset: number, length: number): string {
  let end = offset;
  while (end < offset + length && data[end] !== 0) {
    end++;
  }
  return new TextDecoder().decode(data.slice(offset, end));
}

/**
 * Read an octal number from a Uint8Array
 */
function readOctal(data: Uint8Array, offset: number, length: number): number {
  const str = readString(data, offset, length).trim();
  if (!str) return 0;
  return parseInt(str, 8);
}

/**
 * Check if a block is all zeros
 */
function isZeroBlock(data: Uint8Array, offset: number): boolean {
  for (let i = 0; i < BLOCK_SIZE; i++) {
    if (data[offset + i] !== 0) return false;
  }
  return true;
}

/**
 * Read file content for symlink fallback
 */
function readFileContent(
  fs: any,
  linkname: string,
  entryName: string,
  destPath: string,
  stripPrefix: number
): string | null {
  // Try to resolve the symlink relative to the entry's directory
  const entryParts = entryName.split('/').filter((p: string) => p !== '');
  const strippedParts = entryParts.slice(stripPrefix);
  strippedParts.pop(); // Remove filename
  const entryDir = strippedParts.join('/');

  // Resolve the linkname relative to the entry's directory
  let resolvedPath = linkname;
  if (!linkname.startsWith('/')) {
    resolvedPath = destPath + '/' + entryDir + '/' + linkname;
  }

  try {
    return fs.readFileSync(resolvedPath, 'utf-8');
  } catch (e) {
    return null;
  }
}

// ============================================================================
// Module Exports
// ============================================================================

export function createTarModule(): any {
  return {
    decompressGzip,
    parseTar,
    extractTarball,
    extractTarballToList,
  };
}
