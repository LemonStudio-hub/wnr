/**
 * Built-in path module implementation.
 *
 * Emulates Node.js's path module using the path-utils functions.
 */
import {
  join,
  resolve,
  dirname,
  basename,
  extname,
  normalize,
  isAbsolute,
  relative,
  sep,
  delimiter,
} from '../path-utils';

/**
 * Create a path module instance.
 */
export function createPathModule(): typeof import('path') {
  return {
    join,
    resolve,
    dirname,
    basename,
    extname,
    normalize,
    isAbsolute,
    relative,
    sep,
    delimiter,
    posix: {
      join,
      resolve,
      dirname,
      basename,
      extname,
      normalize,
      isAbsolute,
      relative,
      sep: '/',
      delimiter: ':',
    },
    win32: {
      join,
      resolve,
      dirname,
      basename,
      extname,
      normalize,
      isAbsolute,
      relative,
      sep: '/',
      delimiter: ':',
    },
    // Deprecated but still used
    _makeLong: (p: string) => p,
    parse: (p: string) => {
      const dir = dirname(p);
      const base = basename(p);
      const ext = extname(p);
      const name = basename(p, ext);
      return { root: '/', dir, base, ext, name };
    },
    format: (p: { dir?: string; base?: string; ext?: string; name?: string }) => {
      if (p.base) {
        return join(p.dir || '', p.base);
      }
      return join(p.dir || '', (p.name || '') + (p.ext || ''));
    },
  } as any;
}
