/**
 * Path manipulation utilities for the browser environment.
 *
 * These functions emulate Node.js's path module without requiring fs access.
 */

/** Path separator for the virtual filesystem */
export const sep = '/';

/** Platform-specific path delimiter */
export const delimiter = ':';

/**
 * Check if a path is absolute.
 */
export function isAbsolute(path: string): boolean {
  return path.startsWith('/');
}

/**
 * Check if a path is relative (starts with ./ or ../).
 */
export function isRelative(path: string): boolean {
  return path.startsWith('./') || path.startsWith('../');
}

/**
 * Check if a path is a module specifier (not relative or absolute).
 */
export function isModuleSpecifier(path: string): boolean {
  return !isAbsolute(path) && !isRelative(path);
}

/**
 * Split a path into directory and file components.
 */
export function splitPath(path: string): { dir: string; base: string } {
  const lastSlash = path.lastIndexOf('/');
  if (lastSlash === -1) {
    return { dir: '.', base: path };
  }
  return {
    dir: path.slice(0, lastSlash) || '/',
    base: path.slice(lastSlash + 1),
  };
}

/**
 * Get the directory name of a path.
 */
export function dirname(path: string): string {
  const { dir } = splitPath(path);
  return dir;
}

/**
 * Get the base name of a path, optionally removing an extension.
 */
export function basename(path: string, ext?: string): string {
  const { base } = splitPath(path);
  if (ext && base.endsWith(ext)) {
    return base.slice(0, -ext.length);
  }
  return base;
}

/**
 * Get the extension of a file path.
 */
export function extname(path: string): string {
  const base = basename(path);
  const dotIndex = base.lastIndexOf('.');
  if (dotIndex === -1 || dotIndex === 0) {
    return '';
  }
  return base.slice(dotIndex);
}

/**
 * Normalize a path, resolving . and .. segments.
 */
export function normalize(path: string): string {
  if (path === '') {
    return '.';
  }

  const isAbsolute = path.startsWith('/');
  const parts = path.split('/').filter(Boolean);
  const resolved: string[] = [];

  for (const part of parts) {
    if (part === '.') {
      continue;
    }
    if (part === '..') {
      if (resolved.length > 0 && resolved[resolved.length - 1] !== '..') {
        resolved.pop();
      } else if (!isAbsolute) {
        resolved.push('..');
      }
    } else {
      resolved.push(part);
    }
  }

  const normalized = resolved.join('/');
  return isAbsolute ? '/' + normalized : normalized || '.';
}

/**
 * Join multiple path segments into a single path.
 */
export function join(...paths: string[]): string {
  const filtered = paths.filter(Boolean);
  if (filtered.length === 0) {
    return '.';
  }
  return normalize(filtered.join('/'));
}

/**
 * Resolve a sequence of paths to an absolute path.
 */
export function resolve(...paths: string[]): string {
  let resolved = '';
  let isAbsolute = false;

  for (let i = paths.length - 1; i >= 0; i--) {
    const path = paths[i];
    if (path === '') continue;

    if (path.startsWith('/')) {
      resolved = path + (resolved ? '/' + resolved : '');
      isAbsolute = true;
      break;
    } else {
      resolved = path + (resolved ? '/' + resolved : '');
    }
  }

  if (!isAbsolute) {
    resolved = '/' + resolved;
  }

  return normalize(resolved);
}

/**
 * Get the relative path from one path to another.
 */
export function relative(from: string, to: string): string {
  const fromParts = resolve(from).split('/').filter(Boolean);
  const toParts = resolve(to).split('/').filter(Boolean);

  // Find common prefix
  let commonLength = 0;
  const minLength = Math.min(fromParts.length, toParts.length);
  for (let i = 0; i < minLength; i++) {
    if (fromParts[i] === toParts[i]) {
      commonLength++;
    } else {
      break;
    }
  }

  // Build relative path
  const upCount = fromParts.length - commonLength;
  const upParts = Array(upCount).fill('..');
  const downParts = toParts.slice(commonLength);

  const relativePath = [...upParts, ...downParts].join('/');
  return relativePath || '.';
}

/**
 * Check if a path looks like a file (has an extension).
 */
export function looksLikeFile(path: string): boolean {
  const ext = extname(path);
  return ext !== '' && ext !== '/';
}
